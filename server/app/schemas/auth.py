from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict


class BootstrapRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    username: str = ""
    password: str = ""
    deviceLabel: str = ""


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    username: str = ""
    password: str = ""
    accessToken: str = ""
    deviceLabel: str = ""


class ChangePasswordRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    currentPassword: str = ""
    newPassword: str = ""
    newPasscode: str = ""


class CreateUserRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    username: str = ""
    password: str = ""
    role: Literal["owner", "member", "friend"] = "member"


class CreateApiTokenRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str = ""
    expiresInDays: float = 0
