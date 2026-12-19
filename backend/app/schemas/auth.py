from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.core.security import validate_password_strength
from app.models.enums import PreferredLanguage


class StudentProfileOut(BaseModel):
    target_exam: str
    daily_study_goal_minutes: int
    daily_question_goal: int
    preparation_start_date: date
    preferred_language: str
    current_streak: int
    longest_streak: int
    total_points: int
    total_study_minutes: int
    last_activity_date: Optional[date] = None

    model_config = {"from_attributes": True}


class UserOut(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    role: str
    is_active: bool
    totp_enabled: bool = False
    last_login_at: Optional[datetime] = None
    created_at: datetime
    student_profile: Optional[StudentProfileOut] = None

    model_config = {"from_attributes": True}


class StudentRegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    target_exam: str = Field(default="TNPSC Group IV", min_length=2, max_length=100)
    daily_study_goal_minutes: int = Field(default=60, ge=15, le=480)
    daily_question_goal: int = Field(default=20, ge=5, le=200)
    preparation_start_date: Optional[date] = None
    preferred_language: PreferredLanguage = PreferredLanguage.TA

    @field_validator("password")
    @classmethod
    def check_password_strength(cls, v: str) -> str:
        return validate_password_strength(v)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)
    otp_code: Optional[str] = Field(default=None, max_length=12)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserOut


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=16)
    new_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def check_password_strength(cls, v: str) -> str:
        return validate_password_strength(v)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def check_password_strength(cls, v: str) -> str:
        return validate_password_strength(v)


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    target_exam: Optional[str] = Field(default=None, min_length=2, max_length=100)
    daily_study_goal_minutes: Optional[int] = Field(default=None, ge=15, le=480)
    daily_question_goal: Optional[int] = Field(default=None, ge=5, le=200)
    preparation_start_date: Optional[date] = None
    preferred_language: Optional[PreferredLanguage] = None


class TotpSetupResponse(BaseModel):
    secret: str
    otpauth_uri: str


class TotpCodeRequest(BaseModel):
    otp_code: str = Field(..., min_length=6, max_length=12)


class TotpDisableRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    otp_code: str = Field(..., min_length=6, max_length=12)
