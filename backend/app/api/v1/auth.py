from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.limiter import limiter
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    generate_reset_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.db.session import get_db
from app.models.enums import UserRole
from app.models.user import StudentProfile, User
from app.schemas.auth import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    ProfileUpdateRequest,
    RefreshTokenRequest,
    ResetPasswordRequest,
    StudentRegisterRequest,
    TokenResponse,
    UserOut,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])
settings = get_settings()


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit(settings.RATE_LIMIT_AUTH)
def register_student(
    request: Request,
    payload: StudentRegisterRequest,
    db: Session = Depends(get_db),
):
    normalized_email = payload.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="இந்த மின்னஞ்சல் முகவரி ஏற்கனவே பதிவு செய்யப்பட்டுள்ளது.",
        )

    user = User(
        email=normalized_email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        role=UserRole.STUDENT.value,
        is_active=True,
        is_verified=True,
        last_login_at=datetime.now(timezone.utc),
    )
    db.add(user)
    db.flush()

    profile = StudentProfile(
        user_id=user.id,
        target_exam=payload.target_exam.strip(),
        daily_study_goal_minutes=payload.daily_study_goal_minutes,
        daily_question_goal=payload.daily_question_goal,
        preparation_start_date=payload.preparation_start_date or date.today(),
        preferred_language=payload.preferred_language.value,
    )
    db.add(profile)
    db.commit()
    db.refresh(user)
    user = db.scalar(select(User).options(joinedload(User.student_profile)).where(User.id == user.id))

    return TokenResponse(
        access_token=create_access_token(user.id, user.role),
        refresh_token=create_refresh_token(user.id, user.role),
        user=UserOut.model_validate(user),
    )


@router.post("/login", response_model=TokenResponse)
@limiter.limit(settings.RATE_LIMIT_AUTH)
def login(
    request: Request,
    payload: LoginRequest,
    db: Session = Depends(get_db),
):
    normalized_email = payload.email.strip().lower()
    user = db.scalar(
        select(User).options(joinedload(User.student_profile)).where(User.email == normalized_email)
    )
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="மின்னஞ்சல் அல்லது கடவுச்சொல் தவறானது.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="இந்தக் கணக்கு முடக்கப்பட்டுள்ளது.",
        )

    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user)

    return TokenResponse(
        access_token=create_access_token(user.id, user.role),
        refresh_token=create_refresh_token(user.id, user.role),
        user=UserOut.model_validate(user),
    )


@router.post("/refresh", response_model=TokenResponse)
def refresh_access_token(payload: RefreshTokenRequest, db: Session = Depends(get_db)):
    decoded = decode_token(payload.refresh_token)
    if not decoded or decoded.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="செல்லுபடியாகாத புதுப்பிப்பு டோக்கன்.",
        )
    user_id = decoded.get("sub")
    user = db.scalar(
        select(User).options(joinedload(User.student_profile)).where(User.id == int(user_id))
    )
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="பயனர் கிடைக்கவில்லை.")

    return TokenResponse(
        access_token=create_access_token(user.id, user.role),
        refresh_token=create_refresh_token(user.id, user.role),
        user=UserOut.model_validate(user),
    )


@router.post("/logout")
def logout():
    return {"message": "வெற்றிகரமாக வெளியேறிவிட்டீர்கள்."}


@router.post("/forgot-password")
@limiter.limit(settings.RATE_LIMIT_AUTH)
def forgot_password(
    request: Request,
    payload: ForgotPasswordRequest,
    db: Session = Depends(get_db),
):
    normalized_email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized_email))
    dev_reset_token = None
    if user:
        raw_token, token_hash = generate_reset_token()
        user.reset_token_hash = token_hash
        user.reset_token_expires_at = datetime.now(timezone.utc) + timedelta(
            minutes=settings.PASSWORD_RESET_EXPIRE_MINUTES
        )
        db.commit()
        if settings.ENVIRONMENT == "development":
            dev_reset_token = raw_token

    response = {
        "message": "உங்கள் மின்னஞ்சல் பதிவு செய்யப்பட்டிருந்தால், கடவுச்சொல் மீட்டமைப்பு இணைப்பு அனுப்பப்பட்டுள்ளது.",
    }
    if dev_reset_token:
        response["dev_reset_token"] = dev_reset_token
    return response


@router.post("/reset-password")
@limiter.limit(settings.RATE_LIMIT_AUTH)
def reset_password(
    request: Request,
    payload: ResetPasswordRequest,
    db: Session = Depends(get_db),
):
    token_hash = hash_token(payload.token)
    user = db.scalar(select(User).where(User.reset_token_hash == token_hash))
    now = datetime.now(timezone.utc)

    if not user or not user.reset_token_expires_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="கடவுச்சொல் மீட்டமைப்பு டோக்கன் தவறானது அல்லது காலாவதியானது.",
        )

    expires_at = user.reset_token_expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="கடவுச்சொல் மீட்டமைப்பு டோக்கன் காலாவதியாகிவிட்டது.",
        )

    user.password_hash = hash_password(payload.new_password)
    user.reset_token_hash = None
    user.reset_token_expires_at = None
    db.commit()
    return {"message": "கடவுச்சொல் வெற்றிகரமாக மாற்றப்பட்டது."}


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user = db.scalar(
        select(User).options(joinedload(User.student_profile)).where(User.id == current_user.id)
    )
    return UserOut.model_validate(user)


@router.patch("/me", response_model=UserOut)
def update_my_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user = db.scalar(
        select(User).options(joinedload(User.student_profile)).where(User.id == current_user.id)
    )
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()

    if user.student_profile is None and user.role == UserRole.STUDENT.value:
        user.student_profile = StudentProfile(user_id=user.id)
        db.add(user.student_profile)
        db.flush()

    if user.student_profile is not None:
        if payload.target_exam is not None:
            user.student_profile.target_exam = payload.target_exam.strip()
        if payload.daily_study_goal_minutes is not None:
            user.student_profile.daily_study_goal_minutes = payload.daily_study_goal_minutes
        if payload.daily_question_goal is not None:
            user.student_profile.daily_question_goal = payload.daily_question_goal
        if payload.preparation_start_date is not None:
            user.student_profile.preparation_start_date = payload.preparation_start_date
        if payload.preferred_language is not None:
            user.student_profile.preferred_language = payload.preferred_language.value

    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="தற்போதைய கடவுச்சொல் தவறானது.",
        )
    current_user.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"message": "கடவுச்சொல் வெற்றிகரமாக மாற்றப்பட்டது."}
