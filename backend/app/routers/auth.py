import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field

from app.database import db_session, utc_now

router = APIRouter(prefix="/api/auth", tags=["auth"])

ALLOWED_PUBLIC_ROLES = {"Engineer", "Project Reviewer", "Structural Auditor"}


def hash_password(password: str, salt: Optional[str] = None) -> str:
    s = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), s.encode("utf-8"), 120_000)
    return f"{s}${dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt, hex_hash = stored.split("$", 1)
    except ValueError:
        return False
    expected = hash_password(password, salt)
    return hmac.compare_digest(expected, stored)


def seed_default_engineer() -> None:
    with db_session() as conn:
        exists = conn.execute("SELECT id FROM users WHERE email = ?", ("engineer@dprguardian.in",)).fetchone()
        if not exists:
            conn.execute(
                """
                INSERT INTO users (full_name, email, organisation, designation, role, password_hash, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "Arjun Mehta",
                    "engineer@dprguardian.in",
                    "Highway Infrastructure Audit Cell",
                    "Senior Highway Engineer",
                    "Engineer",
                    hash_password("DprGuardian@2026"),
                    utc_now(),
                ),
            )


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2)
    email: str = Field(..., min_length=5)
    organisation: str = ""
    designation: str = ""
    role: str = "Engineer"
    password: str = Field(..., min_length=8)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5)
    password: str = Field(..., min_length=1)
    remember_me: bool = False


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=5)


def _create_session(user_id: int, remember_me: bool = False) -> str:
    token = secrets.token_urlsafe(36)
    days = 14 if remember_me else 1
    expires = (datetime.now(timezone.utc) + timedelta(days=days)).isoformat()
    with db_session() as conn:
        conn.execute(
            "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
            (token, user_id, expires, utc_now()),
        )
    return token


def _get_user_from_token(authorization: Optional[str]) -> Optional[dict]:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT u.id, u.full_name, u.email, u.organisation, u.designation, u.role, u.created_at, s.expires_at
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token = ?
            """,
            (token,),
        ).fetchone()
    if not row:
        return None
    if row["expires_at"] < utc_now():
        return None
    d = dict(row)
    d.pop("expires_at", None)
    return d


@router.post("/register")
def register_user(payload: RegisterRequest):
    email_clean = payload.email.strip().lower()
    if "@" not in email_clean or "." not in email_clean.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid work email address.")

    # Never allow self-granting privileged administrator permissions
    safe_role = payload.role if payload.role in ALLOWED_PUBLIC_ROLES else "Engineer"
    pw_hash = hash_password(payload.password)
    now = utc_now()

    with db_session() as conn:
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (email_clean,)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="An account with this email already exists.")
        cur = conn.execute(
            """
            INSERT INTO users (full_name, email, organisation, designation, role, password_hash, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.full_name.strip(),
                email_clean,
                payload.organisation.strip(),
                payload.designation.strip(),
                safe_role,
                pw_hash,
                now,
            ),
        )
        uid = cur.lastrowid
        user = dict(
            conn.execute(
                "SELECT id, full_name, email, organisation, designation, role, created_at FROM users WHERE id = ?",
                (uid,),
            ).fetchone()
        )

    token = _create_session(uid, remember_me=True)
    return {"token": token, "user": user}


@router.post("/login")
def login_user(payload: LoginRequest):
    email_clean = payload.email.strip().lower()
    with db_session() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email_clean,)).fetchone()
    if not row or not verify_password(payload.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email address or password.")

    token = _create_session(row["id"], remember_me=payload.remember_me)
    user = {
        "id": row["id"],
        "full_name": row["full_name"],
        "email": row["email"],
        "organisation": row["organisation"],
        "designation": row["designation"],
        "role": row["role"],
        "created_at": row["created_at"],
    }
    return {"token": token, "user": user}


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest):
    email_clean = payload.email.strip().lower()
    if "@" not in email_clean:
        raise HTTPException(status_code=400, detail="Enter a valid email address.")
    with db_session() as conn:
        row = conn.execute("SELECT id FROM users WHERE email = ?", (email_clean,)).fetchone()
    return {
        "submitted": True,
        "account_found": bool(row),
        "message": "If an account matches that email, password reset instructions have been queued for your organisation administrator.",
    }


@router.get("/me")
def get_current_user(authorization: Optional[str] = Header(default=None)):
    user = _get_user_from_token(authorization)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated or session expired.")
    return {"user": user}


@router.post("/logout")
def logout_user(authorization: Optional[str] = Header(default=None)):
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        with db_session() as conn:
            conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
    return {"logged_out": True}
