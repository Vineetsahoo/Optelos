import hashlib
import secrets


def hash_password(password: str) -> str:
    """Salted scrypt hash, stored as 'scrypt$<salt>$<hash>'"""
    salt = secrets.token_bytes(16)
    return f"scrypt${salt.hex()}${hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1).hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, salt, digest = stored.split("$")
        check = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1)
    except ValueError:
        return False
    return secrets.compare_digest(check.hex(), digest)
