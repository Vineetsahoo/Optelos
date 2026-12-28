#!/usr/bin/env bash
# Encrypted database backup. Needs DATABASE_URL, BACKUP_PASSPHRASE, gpg and the Postgres client tools.
#   backup.sh dump FILE      write an encrypted dump of the database
#   backup.sh restore FILE   load it into an empty database (fails, changing nothing, if the tables already exist)
#   backup.sh check          confirm the database holds a migrated schema with tables
set -euo pipefail

: "${DATABASE_URL:?set DATABASE_URL}"
url="${DATABASE_URL/#postgresql+psycopg:/postgresql:}"

passphrase() {
  # the dump may be stored somewhere others can download it, so a short passphrase is refused
  if [ "${#BACKUP_PASSPHRASE}" -lt 20 ]; then echo "BACKUP_PASSPHRASE must be at least 20 characters" >&2; exit 1; fi
}

crypt() { gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 "$@" 3<<<"$BACKUP_PASSPHRASE"; }

case "${1:-}" in
  dump)
    : "${BACKUP_PASSPHRASE:?set BACKUP_PASSPHRASE}"; passphrase
    pg_dump --format=custom --no-owner --no-privileges "$url" | crypt --symmetric --cipher-algo AES256 --output "$2"
    ;;
  restore)
    : "${BACKUP_PASSPHRASE:?set BACKUP_PASSPHRASE}"; passphrase
    plain="$(mktemp)"; trap 'rm -f "$plain"' EXIT
    crypt --decrypt "$2" > "$plain"  # decrypt fully first, so a wrong passphrase never touches the database
    pg_restore --no-owner --no-privileges --exit-on-error --single-transaction --dbname "$url" "$plain"
    ;;
  check)
    result="$(psql "$url" -XAtc "SELECT (SELECT count(*) FROM alembic_version), (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public')")"
    if [ "${result%%|*}" != 1 ] || [ "${result##*|}" -lt 2 ]; then echo "not a complete Optelos database" >&2; exit 1; fi
    echo "schema present: ${result##*|} tables"
    ;;
  *) echo "usage: backup.sh dump FILE | restore FILE | check" >&2; exit 2 ;;
esac
