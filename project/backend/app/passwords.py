import hashlib
import secrets

# scrypt N, r, p. OWASP lists N=2^15, r=8, p=3 (32 MiB) as equivalent to its N=2^17, p=1 minimum, and it fits the
# 512 MB free tier. The old setting (N=2^14, p=1) was below that line. Stored hashes carry their own parameters.
CURRENT = (2**15, 8, 3)
LEGACY = (2**14, 8, 1)  # hashes stored as 'scrypt$<salt>$<hash>' before parameters were recorded
_MAXMEM = 192 * 1024 * 1024


def _scrypt(password: str, salt: bytes, n: int, r: int, p: int) -> str:
    return hashlib.scrypt(password.encode(), salt=salt, n=n, r=r, p=p, maxmem=_MAXMEM).hex()


def hash_password(password: str) -> str:
    """Salted scrypt hash, stored as 'scrypt$<N>$<r>$<p>$<salt>$<hash>'"""
    n, r, p = CURRENT
    salt = secrets.token_bytes(16)
    return f"scrypt${n}${r}${p}${salt.hex()}${_scrypt(password, salt, n, r, p)}"


def _parse(stored: str):
    parts = stored.split("$")
    if parts[0] != "scrypt":
        raise ValueError("unknown algorithm")
    if len(parts) == 3:
        return (*LEGACY, parts[1], parts[2])
    if len(parts) == 6:
        n, r, p = int(parts[1]), int(parts[2]), int(parts[3])
        if not (2**10 <= n <= 2**17 and n & (n - 1) == 0 and 1 <= r <= 16 and 1 <= p <= 16):  # a tampered row cannot ask for huge work
            raise ValueError("parameters out of range")
        return n, r, p, parts[4], parts[5]
    raise ValueError("bad format")


def verify_password(password: str, stored: str) -> bool:
    try:
        n, r, p, salt, digest = _parse(stored)
        check = _scrypt(password, bytes.fromhex(salt), n, r, p)
    except (ValueError, TypeError):
        return False
    return secrets.compare_digest(check, digest)


def needs_rehash(stored: str) -> bool:
    """True when the hash uses older parameters; sign-in then stores a fresh one"""
    try:
        return _parse(stored)[:3] != CURRENT
    except ValueError:
        return False
