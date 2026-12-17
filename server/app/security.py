from __future__ import annotations

import hashlib
import hmac
import math
import re
import secrets
import threading
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

SCRYPT_N = 16384
SCRYPT_R = 8
SCRYPT_P = 1
SCRYPT_KEYLEN = 64

SESSION_TTL_DAYS = 90
DOWNLOAD_TICKET_TTL_SECONDS = 5 * 60
RATE_WINDOW_SECONDS = 5 * 60
MAX_FAILED_ATTEMPTS = 10

_BEARER_RE = re.compile(r"^Bearer\s+(\S+)$", re.IGNORECASE)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def iso_now() -> str:
    return utc_now().isoformat(timespec="milliseconds").replace("+00:00", "Z")


def iso_after_days(days: float) -> str:
    return (utc_now() + timedelta(days=days)).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def parse_iso_timestamp(value: str | None) -> float | None:
    if not value:
        return None
    try:
        normalized = value.replace("Z", "+00:00")
        return datetime.fromisoformat(normalized).timestamp()
    except ValueError:
        return None


def is_expired(iso_value: str | None, now_ts: float | None = None) -> bool:
    ts = parse_iso_timestamp(iso_value)
    if ts is None:
        return False
    return ts <= (time.time() if now_ts is None else now_ts)


def hash_password(password: str, salt: str | None = None) -> tuple[str, str]:
    """Derive a 64-byte scrypt hash compatible with Node's crypto.scryptSync."""
    used_salt = salt or secrets.token_hex(16)
    derived = hashlib.scrypt(
        str(password).encode("utf-8"),
        salt=used_salt.encode("utf-8"),
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
        dklen=SCRYPT_KEYLEN,
    ).hex()
    return used_salt, derived


def verify_password(password: str, salt: str | None, expected_hash: str | None) -> bool:
    if not salt or not expected_hash:
        return False
    try:
        derived = hashlib.scrypt(
            str(password).encode("utf-8"),
            salt=salt.encode("utf-8"),
            n=SCRYPT_N,
            r=SCRYPT_R,
            p=SCRYPT_P,
            dklen=SCRYPT_KEYLEN,
        )
        expected = bytes.fromhex(expected_hash)
    except ValueError:
        return False
    if len(derived) != len(expected):
        return False
    return hmac.compare_digest(derived, expected)


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(str(raw_token).encode("utf-8")).hexdigest()


def generate_id(prefix: str) -> str:
    return f"{prefix}-{int(time.time() * 1000):x}-{secrets.token_hex(4)}"


def generate_session_token() -> str:
    return f"ths_{secrets.token_hex(24)}"


def generate_api_token() -> str:
    return f"tht_{secrets.token_hex(24)}"


def format_token_prefix(raw_token: str) -> str:
    if len(raw_token) <= 14:
        return raw_token
    return f"{raw_token[:10]}…{raw_token[-4:]}"


def generate_invite_token() -> str:
    return f"inv-{secrets.token_urlsafe(32)}"


def generate_download_ticket() -> str:
    return f"dl_{secrets.token_hex(20)}"


def extract_bearer_token(auth_header: str | None, fallback: str | None = None) -> str:
    if auth_header:
        match = _BEARER_RE.match(auth_header.strip())
        if match:
            return match.group(1).strip()
    if fallback and fallback.strip():
        return fallback.strip()
    return ""


class LoginRateLimiter:
    """Thread-safe in-memory per-IP login failure rate limiter (10 attempts / 5 min)."""

    def __init__(
        self,
        window_seconds: int = RATE_WINDOW_SECONDS,
        max_attempts: int = MAX_FAILED_ATTEMPTS,
    ) -> None:
        self._window = window_seconds
        self._max = max_attempts
        self._attempts: dict[str, tuple[int, float]] = {}
        self._lock = threading.Lock()

    def check(self, ip: str) -> tuple[bool, int]:
        key = ip or "unknown"
        now = time.monotonic()
        with self._lock:
            entry = self._attempts.get(key)
            if not entry:
                return True, 0
            count, first_at = entry
            elapsed = now - first_at
            if elapsed > self._window:
                self._attempts.pop(key, None)
                return True, 0
            if count >= self._max:
                retry_seconds = max(1, math.ceil(self._window - elapsed))
                return False, retry_seconds
            return True, 0

    def record_failure(self, ip: str) -> None:
        key = ip or "unknown"
        now = time.monotonic()
        with self._lock:
            entry = self._attempts.get(key)
            if not entry or (now - entry[1]) > self._window:
                self._attempts[key] = (1, now)
            else:
                self._attempts[key] = (entry[0] + 1, entry[1])

    def reset(self, ip: str) -> None:
        with self._lock:
            self._attempts.pop(ip or "unknown", None)


@dataclass
class DownloadTicket:
    user_id: str
    username: str
    expires_at: float


class DownloadTicketStore:
    """Thread-safe ephemeral APK download ticket store (5-minute TTL)."""

    def __init__(self, ttl_seconds: int = DOWNLOAD_TICKET_TTL_SECONDS) -> None:
        self._ttl = ttl_seconds
        self._tickets: dict[str, DownloadTicket] = {}
        self._lock = threading.Lock()

    def _prune_locked(self, now: float) -> None:
        expired = [k for k, v in self._tickets.items() if v.expires_at <= now]
        for k in expired:
            self._tickets.pop(k, None)

    def issue(self, user_id: str, username: str) -> tuple[str, int]:
        now = time.time()
        raw = generate_download_ticket()
        with self._lock:
            self._prune_locked(now)
            self._tickets[hash_token(raw)] = DownloadTicket(
                user_id=user_id,
                username=username,
                expires_at=now + self._ttl,
            )
        return raw, self._ttl

    def verify(self, ticket: str) -> DownloadTicket | None:
        clean = ticket.strip()
        if not clean:
            return None
        now = time.time()
        with self._lock:
            self._prune_locked(now)
            entry = self._tickets.get(hash_token(clean))
            if not entry or entry.expires_at <= now:
                return None
            return entry

    def revoke_for_user(self, user_id: str) -> None:
        with self._lock:
            to_remove = [k for k, v in self._tickets.items() if v.user_id == user_id]
            for k in to_remove:
                self._tickets.pop(k, None)
