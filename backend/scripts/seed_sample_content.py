"""Idempotent script to populate chapters, TNPSC Tamil questions, mock tests across all categories,
and starter learning progress into the local database."""

from datetime import date, timedelta
from pathlib import Path
import sys

from sqlalchemy import delete, func, select

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.security import hash_password  # noqa: E402
from app.db.base import utc_now  # noqa: E402
from app.db.seed import seed_default_accounts  # noqa: E402
from app.db.session import SessionLocal  # noqa: E402
from app.db.starter_bank import STARTER_QUESTIONS, ensure_starter_question_bank  # noqa: E402
from app.models.assessment import (  # noqa: E402
    MockTest,
    MockTestQuestion,
    StudentAnswer,
    TestAttempt,
)
from app.models.enums import (  # noqa: E402
    AchievementCategory,
    DocumentSourceType,
    MockTestCategory,
    PreferredLanguage,
    QuestionCategory,
    QuestionDifficulty,
    QuestionFormat,
    RevisionSourceReason,
    StudyTaskType,
    TestAttemptStatus,
    UserRole,
    VerificationStatus,
)
from app.models.learning import (  # noqa: E402
    Achievement,
    Bookmark,
    DailyProgress,
    Leaderboard,
    RevisionItem,
    StudyPlan,
)
from app.models.library import DocumentChunk, Textbook, TextbookChapter  # noqa: E402
from app.models.question import Question, QuestionOption  # noqa: E402
from app.models.user import StudentProfile, User  # noqa: E402
from app.services.pdf_processor import _resolve_chapter_for_page  # noqa: E402
from app.services.progress_service import _week_start  # noqa: E402


BOOK_CHAPTER_CATALOG: dict[int, list[tuple[int, str, int, int]]] = {
    # Class 6 Full Book (197 PDF pages)
    1: [
        (1, "மொழி — இன்பத்தமிழ், தமிழ்க்கும்மி, வளர்தமிழ்", 10, 31),
        (2, "இயற்கை — சிலப்பதிகாரம், காணி நிலம், சிறகின் ஓசை", 32, 57),
        (3, "அறிவியல், தொழில்நுட்பம் — அறிவியல் ஆத்திசூடி, கணியனின் நண்பன்", 58, 83),
        (4, "கல்வி — மூதுரை, கல்விக்கண் திறந்தவர், நூலகம் நோக்கி", 84, 105),
        (5, "நாகரிகம், பண்பாடு — ஆசாரக்கோவை, தமிழர் பெருவிழா", 106, 129),
        (6, "தொழில், வணிகம் — நானிலம் படைத்தவன், வளரும் வணிகம்", 130, 151),
        (7, "நாடு, சமூகம் — பாரதம் அன்றைய நாற்றங்கால், வேலுநாச்சியார்", 152, 169),
        (8, "அறம், தத்துவம் — பராபரக் கண்ணி, பசிப்பிணி போக்கிய பாவை", 170, 185),
        (9, "மனிதம், ஆளுமை — ஆசிய ஜோதி, மனிதநேயம், அணி இலக்கணம்", 186, 197),
    ],
    # Class 10 New Syllabus (248 PDF pages)
    4: [
        (1, "அமுதஊற்று — அன்னை மொழியே, இரட்டுற மொழிதல்", 10, 35),
        (2, "உயிரின் ஓசை — கேட்கிறதா என்குரல், காற்றே வா", 36, 59),
        (3, "கூட்டாஞ்சோறு — காசிக்காண்டம், மலைபடுகடாம், திருக்குறள்", 60, 83),
        (4, "நான்காம் தமிழ் — செயற்கை நுண்ணறிவு, பரிபாடல்", 84, 109),
        (5, "மணற்கேணி — மொழிபெயர்ப்புக் கல்வி, திருவிளையாடற் புராணம்", 110, 137),
        (6, "நிலா முற்றம் — நிகழ்கலை, கம்பராமாயணம், அகப்பொருள்", 138, 165),
        (7, "விதைநெல் — சிற்றகல் ஒளி, மெய்க்கீர்த்தி, புறப்பொருள்", 166, 191),
        (8, "பெருவழி — சங்க இலக்கியத்தில் அறம், காலக்கணிதம்", 192, 217),
        (9, "அன்பின் மொழி — தேம்பாவணி, அணிகள், திருக்குறள்", 218, 248),
    ],
    # Class 10 Old Syllabus (125 PDF pages)
    5: [
        (1, "வாழ்த்து, திருக்குறள், ஏலாதி, உயர்தனிச் செம்மொழி", 9, 25),
        (2, "சிலப்பதிகாரம், தமிழ் வளர்ச்சி, தொகைநிலைத் தொடர்கள்", 26, 45),
        (3, "கம்பராமாயணம், பெரியபுராணம், புணர்ச்சி", 46, 70),
        (4, "தமிழ்விடுதூது, சீறாப்புராணம், கலித்தொகை", 71, 98),
        (5, "நாலாயிரத் திவ்வியப் பிரபந்தம், வள்ளலார், பா வகைகள்", 99, 125),
    ],
}


def _ensure_book_chapters(db) -> dict[int, list[TextbookChapter]]:
    for book_id, entries in BOOK_CHAPTER_CATALOG.items():
        book = db.get(Textbook, book_id)
        if not book:
            continue
        existing = list(
            db.scalars(select(TextbookChapter).where(TextbookChapter.textbook_id == book_id))
        )
        if not existing:
            for ch_num, title_ta, start_p, end_p in entries:
                db.add(
                    TextbookChapter(
                        textbook_id=book_id,
                        chapter_number=ch_num,
                        title_ta=title_ta,
                        start_page=start_p,
                        end_page=min(end_p, book.total_pages or end_p),
                    )
                )
            db.flush()

            # Re-link existing chunks to detected chapters
            chapters = list(
                db.scalars(
                    select(TextbookChapter)
                    .where(TextbookChapter.textbook_id == book_id)
                    .order_by(TextbookChapter.chapter_number)
                )
            )
            chunks = list(db.scalars(select(DocumentChunk).where(DocumentChunk.textbook_id == book_id)))
            for ch in chunks:
                ch.chapter_id = _resolve_chapter_for_page(chapters, ch.page_number)

    db.commit()
    chapters_by_book: dict[int, list[TextbookChapter]] = {}
    for ch in db.scalars(select(TextbookChapter).order_by(TextbookChapter.textbook_id, TextbookChapter.chapter_number)):
        chapters_by_book.setdefault(ch.textbook_id, []).append(ch)
    return chapters_by_book


def _ensure_mock_tests(db, admin_id: int, published_qs: list[Question], chapters_by_book: dict[int, list[TextbookChapter]]) -> int:
    existing_by_title = {
        mt.title_ta: mt for mt in db.scalars(select(MockTest).order_by(MockTest.id.asc()))
    }
    created_count = 0
    used_q_ids: set[int] = set()

    def _pick(pool: list[Question], count: int) -> list[Question]:
        chosen: list[Question] = []
        for q in pool:
            if q.id not in used_q_ids:
                chosen.append(q)
                used_q_ids.add(q.id)
                if len(chosen) >= count:
                    break
        # Backfill from remaining unused questions if a targeted pool ran out
        if len(chosen) < count:
            for q in published_qs:
                if q.id not in used_q_ids:
                    chosen.append(q)
                    used_q_ids.add(q.id)
                    if len(chosen) >= count:
                        break
        return chosen

    by_class: dict[int, list[Question]] = {}
    by_cat: dict[str, list[Question]] = {}
    for q in published_qs:
        if q.standard_class:
            by_class.setdefault(q.standard_class, []).append(q)
        by_cat.setdefault(q.category, []).append(q)

    first_ch_6 = (chapters_by_book.get(1) or [None])[0]
    first_ch_8 = (chapters_by_book.get(3) or [None])[0]
    first_ch_10 = (chapters_by_book.get(4) or [None])[0]

    # Allocate specific/class/PYQ pools first so each test gets matching non-repeating questions,
    # then allocate general & full-length tests from remaining unused questions.
    ch6_qs = _pick(by_class.get(6, []), 8)
    ch10_qs = _pick(by_class.get(10, []), 8)
    ch8_qs = _pick(by_class.get(8, []), 8)
    cls6_qs = _pick(by_class.get(6, []), 10)
    cls8_qs = _pick(by_class.get(8, []), 10)
    cls10_qs = _pick(by_class.get(10, []), 10)
    pyq_qs = _pick(by_cat.get("previous_year", []) + by_cat.get("tamil_history", []), 14)
    grammar_qs = _pick(by_cat.get("grammar", []) + by_cat.get("vocabulary", []), 10)
    lit_qs = _pick(by_cat.get("literature", []) + by_cat.get("authors_works", []) + by_cat.get("literary_concepts", []), 10)
    full1_qs = _pick(published_qs, 20)
    full2_qs = _pick(published_qs, 20)
    rapid_qs = _pick(published_qs, 10)

    specs: list[dict] = [
        {
            "title_ta": "TNPSC பொதுத் தமிழ் மாதிரித் தேர்வு - 1 (6–10 வகுப்பு)",
            "desc": "6 முதல் 10-ஆம் வகுப்பு தமிழ் பாடநூல்களின் அடிப்படையிலான முழு நீள மாதிரித் தேர்வு.",
            "cat": MockTestCategory.FULL_LENGTH.value,
            "qs": full1_qs,
            "mins": 25,
            "neg": 0.0,
        },
        {
            "title_ta": "TNPSC Group IV முழு நீளத் தமிழ் தேர்வு - 2",
            "desc": "புதிய வினாக்கள் தொகுப்பு — 20 தனித்துவமான சமச்சீர் தமிழ் வினாக்கள்.",
            "cat": MockTestCategory.FULL_LENGTH.value,
            "qs": full2_qs,
            "mins": 25,
            "neg": 0.0,
        },
        {
            "title_ta": "TNPSC இலக்கணம் & இலக்கியம் விரைவுத் தேர்வு",
            "desc": "இலக்கியம், புலவர்கள் மற்றும் இலக்கிய வகைகள் குறித்த தனித்துவ வினாக்கள்.",
            "cat": MockTestCategory.SUBJECT.value,
            "qs": lit_qs,
            "mins": 15,
            "neg": 0.0,
        },
        {
            "title_ta": "தமிழ் இலக்கணம் சிறப்புத் தேர்வு (பிரிவு வாரியாக)",
            "desc": "எழுத்து, சொல், பொருள், யாப்பு, அணி மற்றும் புணர்ச்சி விதிகள்.",
            "cat": MockTestCategory.SUBJECT.value,
            "qs": grammar_qs,
            "mins": 15,
            "neg": 0.25,
        },
        {
            "title_ta": "6-ஆம் வகுப்பு தமிழ் முழுத் தேர்வு",
            "desc": "6-ஆம் வகுப்பு சமச்சீர் தமிழ் இயல் 1 முதல் 9 வரை (மீண்டும் வராத வினாக்கள்).",
            "cat": MockTestCategory.CLASS.value,
            "std": 6,
            "qs": cls6_qs,
            "mins": 15,
            "neg": 0.0,
        },
        {
            "title_ta": "8-ஆம் வகுப்பு தமிழ் முழுத் தேர்வு",
            "desc": "8-ஆம் வகுப்பு தமிழ் இலக்கியம், இலக்கணம் மற்றும் வரலாறு.",
            "cat": MockTestCategory.CLASS.value,
            "std": 8,
            "qs": cls8_qs,
            "mins": 15,
            "neg": 0.0,
        },
        {
            "title_ta": "10-ஆம் வகுப்பு தமிழ் முழுத் தேர்வு",
            "desc": "10-ஆம் வகுப்பு புதிய மற்றும் பழைய பாடத்திட்டம் முக்கிய வினாக்கள்.",
            "cat": MockTestCategory.CLASS.value,
            "std": 10,
            "qs": cls10_qs,
            "mins": 15,
            "neg": 0.0,
        },
        {
            "title_ta": "இயல் 1: மொழி & இன்பத்தமிழ் பயிற்சித் தேர்வு",
            "desc": "6-ஆம் வகுப்பு இயல் 1 அடிப்படைத் தமிழ் மற்றும் இலக்கண வினாக்கள்.",
            "cat": MockTestCategory.CHAPTER.value,
            "std": 6,
            "ch_id": first_ch_6.id if first_ch_6 else None,
            "qs": ch6_qs,
            "mins": 10,
            "neg": 0.0,
        },
        {
            "title_ta": "இயல் 1: அமுதஊற்று & இரட்டுற மொழிதல் தேர்வு",
            "desc": "10-ஆம் வகுப்பு இயல் 1 சிறப்பு வினாத் தொகுப்பு.",
            "cat": MockTestCategory.CHAPTER.value,
            "std": 10,
            "ch_id": first_ch_10.id if first_ch_10 else None,
            "qs": ch10_qs,
            "mins": 10,
            "neg": 0.0,
        },
        {
            "title_ta": "8-ஆம் வகுப்பு இயல் வாரியான பயிற்சித் தேர்வு",
            "desc": "தொல்காப்பியம், நன்னூல் மற்றும் தமிழ்மொழி வாழ்த்து.",
            "cat": MockTestCategory.CHAPTER.value,
            "std": 8,
            "ch_id": first_ch_8.id if first_ch_8 else None,
            "qs": ch8_qs,
            "mins": 10,
            "neg": 0.0,
        },
        {
            "title_ta": "TNPSC Group IV 2022–2025 முந்தைய ஆண்டு வினாத் தேர்வு",
            "desc": "TNPSC பொதுத் தமிழ் முந்தைய ஆண்டு முக்கிய வினாக்கள் தொகுப்பு.",
            "cat": MockTestCategory.PREVIOUS_YEAR.value,
            "year": 2025,
            "qs": pyq_qs,
            "mins": 18,
            "neg": 0.0,
        },
        {
            "title_ta": "10 நிமிட விரைவுத் தனிப்பயன் பயிற்சி (Rapid Drill)",
            "desc": "தினசரி வேகம் மற்றும் துல்லியத்தை உயர்த்தும் 10-வினா சிறப்புத் தேர்வு.",
            "cat": MockTestCategory.CUSTOM.value,
            "qs": rapid_qs,
            "mins": 10,
            "neg": 0.0,
        },
    ]

    for spec in specs:
        title = spec["title_ta"]
        qs = spec["qs"]
        if not qs:
            continue
        existing_mt = existing_by_title.get(title)
        if existing_mt:
            existing_mt.description_ta = spec["desc"]
            existing_mt.total_questions = len(qs)
            existing_mt.max_marks = round(len(qs) * existing_mt.marks_per_question, 2)
            existing_mt.duration_minutes = spec["mins"]
            db.execute(delete(MockTestQuestion).where(MockTestQuestion.mock_test_id == existing_mt.id))
            db.flush()
            for idx, q in enumerate(qs, start=1):
                db.add(MockTestQuestion(mock_test_id=existing_mt.id, question_id=q.id, question_order=idx))
        else:
            mt = MockTest(
                title_ta=title,
                description_ta=spec["desc"],
                test_category=spec["cat"],
                standard_class=spec.get("std"),
                chapter_id=spec.get("ch_id"),
                exam_year=spec.get("year"),
                total_questions=len(qs),
                max_marks=round(len(qs) * 1.5, 2),
                duration_minutes=spec["mins"],
                marks_per_question=1.5,
                negative_marks_per_wrong=spec["neg"],
                is_published=True,
                created_by=admin_id,
            )
            db.add(mt)
            db.flush()
            for idx, q in enumerate(qs, start=1):
                db.add(MockTestQuestion(mock_test_id=mt.id, question_id=q.id, question_order=idx))
            created_count += 1

    db.commit()
    return created_count


def _seed_demo_student_journey(db, published_qs: list[Question], chapters_by_book: dict[int, list[TextbookChapter]]) -> None:
    student = db.scalar(select(User).where(User.email == "student@tamiltnpsc.academy"))
    if not student or len(published_qs) < 12:
        return

    # 1. Seed completed mock test attempts & answers if student has none yet
    has_attempts = db.scalar(select(func.count(TestAttempt.id)).where(TestAttempt.user_id == student.id)) or 0
    if has_attempts == 0:
        mocks = list(db.scalars(select(MockTest).where(MockTest.is_published.is_(True)).order_by(MockTest.id.asc()).limit(2)))
        for m_idx, mt in enumerate(mocks):
            mt_qs = list(
                db.scalars(
                    select(Question)
                    .join(MockTestQuestion, MockTestQuestion.question_id == Question.id)
                    .where(MockTestQuestion.mock_test_id == mt.id)
                    .order_by(MockTestQuestion.question_order)
                )
            )
            if not mt_qs:
                continue
            correct_cnt = 0
            wrong_cnt = 0
            now = utc_now()
            attempt = TestAttempt(
                user_id=student.id,
                mock_test_id=mt.id,
                status=TestAttemptStatus.SUBMITTED.value,
                started_at=now - timedelta(days=2 - m_idx, minutes=18),
                expires_at=now - timedelta(days=2 - m_idx, minutes=3),
                submitted_at=now - timedelta(days=2 - m_idx, minutes=6),
                time_taken_seconds=720 - m_idx * 90,
                total_attempted=len(mt_qs),
                correct_count=0,
                incorrect_count=0,
                unanswered_count=0,
                score=0.0,
                max_score=mt.max_marks,
                accuracy_pct=0.0,
            )
            db.add(attempt)
            db.flush()

            for q_idx, q in enumerate(mt_qs):
                # Intentionally miss every 4th question so analytics & revision centre get realistic items
                is_right = (q_idx + m_idx) % 4 != 3
                chosen = q.correct_answer if is_right else ("D" if q.correct_answer != "D" else "A")
                if is_right:
                    correct_cnt += 1
                else:
                    wrong_cnt += 1
                db.add(
                    StudentAnswer(
                        user_id=student.id,
                        question_id=q.id,
                        test_attempt_id=attempt.id,
                        selected_answer=chosen,
                        is_correct=is_right,
                        time_spent_seconds=38,
                        answered_at=now - timedelta(days=2 - m_idx),
                    )
                )

            attempt.correct_count = correct_cnt
            attempt.incorrect_count = wrong_cnt
            attempt.score = round(correct_cnt * mt.marks_per_question - wrong_cnt * mt.negative_marks_per_wrong, 2)
            attempt.accuracy_pct = round((correct_cnt / len(mt_qs)) * 100.0, 1)

    # 2. Bookmarks & Revision Items
    has_bm = db.scalar(select(func.count(Bookmark.id)).where(Bookmark.user_id == student.id)) or 0
    if has_bm == 0:
        for idx, q in enumerate(published_qs[:6]):
            db.add(
                Bookmark(
                    user_id=student.id,
                    question_id=q.id,
                    note_ta="TNPSC தேர்வுக்கு முக்கியம் — மீண்டும் படிக்கவும்.",
                    is_difficult=(idx % 2 == 0),
                )
            )

    has_rev = db.scalar(select(func.count(RevisionItem.id)).where(RevisionItem.user_id == student.id)) or 0
    if has_rev == 0:
        for idx, q in enumerate(published_qs[2:9]):
            db.add(
                RevisionItem(
                    user_id=student.id,
                    question_id=q.id,
                    chapter_id=q.chapter_id,
                    source_reason=RevisionSourceReason.WRONG_ANSWER.value if idx % 2 == 0 else RevisionSourceReason.DIFFICULT.value,
                    wrong_count=2 if idx < 3 else 1,
                    repetition_stage=idx % 3,
                    next_review_date=date.today() if idx < 4 else date.today() + timedelta(days=2),
                    is_mastered=False,
                )
            )

    # 3. Study Plans
    has_plans = db.scalar(select(func.count(StudyPlan.id)).where(StudyPlan.user_id == student.id)) or 0
    if has_plans == 0:
        ch6 = (chapters_by_book.get(1) or [None])[0]
        ch8 = (chapters_by_book.get(3) or [None])[0]
        ch10 = (chapters_by_book.get(4) or [None])[0]
        tasks = [
            ("6-ஆம் வகுப்பு இயல் 1 — இன்பத்தமிழ் & இலக்கணம்", StudyTaskType.CHAPTER_STUDY.value, ch6.id if ch6 else None, 40, 15, True),
            ("தினசரி 10-வினா தமிழ் பயிற்சித் சவால்", StudyTaskType.DAILY_PRACTICE.value, None, 20, 10, True),
            ("10-ஆம் வகுப்பு இயல் 1 — இரட்டுற மொழிதல்", StudyTaskType.CHAPTER_STUDY.value, ch10.id if ch10 else None, 45, 15, False),
            ("திருக்குறள் & நாலடியார் திருப்புதல்", StudyTaskType.REVISION.value, ch8.id if ch8 else None, 30, 10, False),
            ("TNPSC Group IV முழு நீள மாதிரித் தேர்வு", StudyTaskType.MOCK_TEST.value, None, 35, 30, False),
        ]
        for idx, (title, ttype, cid, mins, qcnt, done) in enumerate(tasks):
            db.add(
                StudyPlan(
                    user_id=student.id,
                    plan_date=date.today() + timedelta(days=0 if idx < 4 else 1),
                    title_ta=title,
                    task_type=ttype,
                    chapter_id=cid,
                    target_minutes=mins,
                    target_questions=qcnt,
                    completed_minutes=mins if done else 0,
                    is_completed=done,
                    completed_at=utc_now() if done else None,
                )
            )

    # 4. Daily Progress (last 10 days for 7-day chart + 30-day calendar)
    has_dp = db.scalar(select(func.count(DailyProgress.id)).where(DailyProgress.user_id == student.id)) or 0
    if has_dp == 0:
        sample_days = [
            (9, 12, 9, 25, 22),
            (8, 15, 12, 30, 30),
            (6, 18, 15, 40, 36),
            (5, 20, 17, 45, 42),
            (4, 14, 11, 30, 28),
            (3, 22, 19, 50, 48),
            (2, 24, 20, 55, 52),
            (1, 20, 18, 45, 46),
            (0, 16, 14, 35, 38),
        ]
        for days_ago, q_att, q_cor, mins, pts in sample_days:
            db.add(
                DailyProgress(
                    user_id=student.id,
                    progress_date=date.today() - timedelta(days=days_ago),
                    questions_attempted=q_att,
                    correct_answers=q_cor,
                    study_minutes=mins,
                    chapters_completed_count=1 if days_ago in (8, 5, 2) else 0,
                    mock_tests_completed=1 if days_ago in (2, 1) else 0,
                    points_earned=pts,
                    goal_met=(mins >= 30 and q_att >= 15),
                )
            )

    # 5. Profile totals + Achievements + Leaderboard (including peer demo learners)
    profile = db.scalar(select(StudentProfile).where(StudentProfile.user_id == student.id))
    if profile and profile.total_points < 100:
        profile.total_points = 324
        profile.current_streak = 7
        profile.longest_streak = 9
        profile.total_study_minutes = 355

    existing_badges = set(db.scalars(select(Achievement.badge_code).where(Achievement.user_id == student.id)))
    starter_badges = [
        ("first_step", "முதல் அடி", "First Step", "முதல் பயிற்சியை நிறைவு செய்தல்", 10),
        ("daily_goal_keeper", "தினசரி இலக்கு நாயகன்", "Daily Goal Keeper", "தினசரி கற்றல் இலக்கை அடைதல்", 20),
        ("streak_3", "3-நாள் தொடர்ச்சி", "3-Day Streak", "தொடர்ந்து 3 நாட்கள் பயிற்சி", 30),
        ("streak_7", "வார சாதனையாளர்", "7-Day Streak", "தொடர்ந்து 7 நாட்கள் பயிற்சி", 70),
    ]
    for code, ta, en, desc, pts in starter_badges:
        if code not in existing_badges:
            db.add(
                Achievement(
                    user_id=student.id,
                    badge_code=code,
                    title_ta=ta,
                    title_en=en,
                    description_ta=desc,
                    category=AchievementCategory.STREAK.value,
                    points_awarded=pts,
                )
            )

    wk_start = _week_start(date.today())
    peer_specs = [
        ("kavya@tamiltnpsc.academy", "காவ்யா செல்வம் (Kavya Selvam)", 410, 140, 88.5, 11),
        ("manikandan@tamiltnpsc.academy", "மணிகண்டன் (Manikandan R)", 275, 105, 81.0, 5),
        ("divya@tamiltnpsc.academy", "திவ்யா பாரதி (Divya Bharathi)", 230, 85, 79.4, 4),
    ]
    peer_users: list[tuple[User, int, int, float, int]] = [(student, 324, 114, 84.2, 7)]
    for email, name, pts, q_att, acc, streak in peer_specs:
        peer = db.scalar(select(User).where(User.email == email))
        if not peer:
            peer = User(
                email=email,
                password_hash=hash_password("Student@12345"),
                full_name=name,
                role=UserRole.STUDENT.value,
                is_active=True,
                is_verified=True,
            )
            db.add(peer)
            db.flush()
            db.add(
                StudentProfile(
                    user_id=peer.id,
                    target_exam="TNPSC Group IV",
                    daily_study_goal_minutes=60,
                    daily_question_goal=20,
                    preparation_start_date=date.today() - timedelta(days=20),
                    preferred_language=PreferredLanguage.TA.value,
                    current_streak=streak,
                    longest_streak=streak + 2,
                    total_points=pts,
                    total_study_minutes=pts + 60,
                )
            )
        peer_users.append((peer, pts, q_att, acc, streak))

    existing_lb_users = set(
        db.scalars(select(Leaderboard.user_id).where(Leaderboard.week_start_date == wk_start))
    )
    for usr, pts, q_att, acc, streak in peer_users:
        if usr.id not in existing_lb_users:
            db.add(
                Leaderboard(
                    user_id=usr.id,
                    week_start_date=wk_start,
                    weekly_points=pts,
                    questions_attempted=q_att,
                    accuracy_pct=acc,
                    streak_days=streak,
                )
            )

    db.commit()


def seed_starter_content() -> None:
    with SessionLocal() as db:
        seed_default_accounts(db)
        admin = db.scalar(select(User).where(User.role == UserRole.ADMIN.value))
        if not admin:
            raise RuntimeError("Admin user not found")

        chapters_by_book = _ensure_book_chapters(db)
        bank_stats = ensure_starter_question_bank(db, admin_id=admin.id)

        published_qs = list(
            db.scalars(
                select(Question)
                .where(Question.verification_status == VerificationStatus.PUBLISHED.value)
                .order_by(Question.id.asc())
            )
        )
        new_mocks = _ensure_mock_tests(db, admin.id, published_qs, chapters_by_book)
        _seed_demo_student_journey(db, published_qs, chapters_by_book)

        total_mocks = db.scalar(select(func.count(MockTest.id))) or 0
        total_chapters = db.scalar(select(func.count(TextbookChapter.id))) or 0
        print(
            f"Seeded {bank_stats['created_questions']} new questions (total published={len(published_qs)}), "
            f"{new_mocks} new mock tests (total={total_mocks}), chapters={total_chapters}."
        )


if __name__ == "__main__":
    seed_starter_content()
