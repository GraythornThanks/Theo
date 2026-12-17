from __future__ import annotations

from pydantic import BaseModel, ConfigDict


class BootstrapRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    setupKey: str = ""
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


class CreateApiTokenRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str = ""
    expiresInDays: float = 0
