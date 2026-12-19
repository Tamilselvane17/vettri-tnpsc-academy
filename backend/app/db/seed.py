from datetime import date
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.models.enums import PreferredLanguage, UserRole
from app.models.user import StudentProfile, User


def seed_default_accounts(db: Session) -> dict[str, str]:
    """Create default accounts in development, or admin in production only if ADMIN_SEED_PASSWORD is set."""
    settings = get_settings()
    created: dict[str, str] = {}

    admin_email = "admin@tamiltnpsc.academy"
    admin_password = settings.ADMIN_SEED_PASSWORD.strip()
    if not admin_password and not settings.is_production:
        admin_password = "Admin@12345"

    if admin_password:
        admin = db.scalar(select(User).where(User.email == admin_email))
        if not admin:
            admin = User(
                email=admin_email,
                password_hash=hash_password(admin_password),
                full_name="TNPSC Academy Admin",
                role=UserRole.ADMIN.value,
                is_active=True,
                is_verified=True,
            )
            db.add(admin)
            created["admin"] = admin_email

    if not settings.is_production:
        student_email = "student@tamiltnpsc.academy"
        student = db.scalar(select(User).where(User.email == student_email))
        if not student:
            student = User(
                email=student_email,
                password_hash=hash_password("Student@12345"),
                full_name="அருண் குமார் (Arun Kumar)",
                role=UserRole.STUDENT.value,
                is_active=True,
                is_verified=True,
            )
            db.add(student)
            db.flush()
            db.add(
                StudentProfile(
                    user_id=student.id,
                    target_exam="TNPSC Group IV",
                    daily_study_goal_minutes=60,
                    daily_question_goal=20,
                    preparation_start_date=date.today(),
                    preferred_language=PreferredLanguage.TA.value,
                )
            )
            created["student"] = student_email

    if created:
        db.commit()
    return created
