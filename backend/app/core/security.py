import base64
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import re
import secrets
import struct
import time
from typing import Any, Optional
from urllib.parse import quote

import bcrypt
from jose import JWTError, jwt

from app.core.config import get_settings

_COMMON_WEAK_PASSWORDS = {
    "password",
    "password123",
    "12345678",
    "123456789",
    "1234567890",
    "qwerty123",
    "admin123",
    "admin@123",
    "admin@12345",
    "student123",
    "student@123",
    "tamil123",
    "letmein123",
    "welcome123",
}


def validate_password_strength(password: str) -> str:
    """Enforce baseline password complexity and reject common weak passwords."""
    if len(password) < 8:
        raise ValueError("கடவுச்சொல் குறைந்தது 8 எழுத்துகள் இருக்க வேண்டும்.")
    if password.strip().lower() in _COMMON_WEAK_PASSWORDS:
        raise ValueError("எளிதில் கணிக்கக்கூடிய கடவுச்சொல்லைப் பயன்படுத்த வேண்டாம்.")
    if not re.search(r"[A-Z]", password) or not re.search(r"[a-z]", password) or not re.search(r"\d", password):
        raise ValueError("கடவுச்சொல்லில் பெரிய எழுத்து (A-Z), சிறிய எழுத்து (a-z) மற்றும் எண் (0-9) இருக்க வேண்டும்.")
    return password


def hash_password(password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(
    subject: str | int,
    role: str,
    token_version: int = 0,
    expires_delta: Optional[timedelta] = None,
) -> str:
    settings = get_settings()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    payload: dict[str, Any] = {
        "sub": str(subject),
        "role": role,
        "type": "access",
        "tv": token_version,
        "exp": expire,
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def create_refresh_token(subject: str | int, role: str, token_version: int = 0) -> str:
    settings = get_settings()
    expire = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    payload: dict[str, Any] = {
        "sub": str(subject),
        "role": role,
        "type": "refresh",
        "tv": token_version,
        "exp": expire,
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_token(token: str) -> Optional[dict[str, Any]]:
    settings = get_settings()
    try:
        return jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except JWTError:
        return None


def generate_reset_token() -> tuple[str, str]:
    raw_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    return raw_token, token_hash


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_totp_secret() -> str:
    """Generate a 160-bit Base32 secret compatible with RFC 6238 authenticator apps."""
    return base64.b32encode(secrets.token_bytes(20)).decode("ascii").rstrip("=")


def build_totp_uri(secret: str, account_email: str, issuer: str = "Tamil TNPSC Academy") -> str:
    label = quote(f"{issuer}:{account_email}")
    issuer_param = quote(issuer)
    return f"otpauth://totp/{label}?secret={secret}&issuer={issuer_param}&algorithm=SHA1&digits=6&period=30"


def _totp_at(secret: str, counter: int) -> str:
    padded = secret.strip().upper().replace(" ", "")
    padding = "=" * ((8 - len(padded) % 8) % 8)
    key = base64.b32decode(padded + padding, casefold=True)
    msg = struct.pack(">Q", counter)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code_int = (struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF) % 1_000_000
    return f"{code_int:06d}"


def verify_totp_code(secret: str, code: str, window: int = 1) -> bool:
    cleaned = (code or "").strip().replace(" ", "")
    if not cleaned.isdigit() or len(cleaned) != 6:
        return False
    try:
        step = int(time.time() // 30)
        for offset in range(-window, window + 1):
            if hmac.compare_digest(_totp_at(secret, step + offset), cleaned):
                return True
    except Exception:
        return False
    return False
