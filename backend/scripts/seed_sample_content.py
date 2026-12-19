"""Idempotent script to populate starter TNPSC Tamil questions and mock tests into the local database."""

from pathlib import Path
import sys

from sqlalchemy import select

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.db.seed import seed_default_accounts  # noqa: E402
from app.db.session import SessionLocal  # noqa: E402
from app.models.assessment import MockTest, MockTestQuestion  # noqa: E402
from app.models.enums import (  # noqa: E402
    DocumentSourceType,
    MockTestCategory,
    QuestionCategory,
    QuestionDifficulty,
    QuestionFormat,
    UserRole,
    VerificationStatus,
)
from app.models.library import Textbook, TextbookChapter  # noqa: E402
from app.models.question import Question, QuestionOption  # noqa: E402
from app.models.user import User  # noqa: E402


STARTER_QUESTIONS = [
    {
        "question_text_ta": "‘தமிழுக்கும் அமுதென்று பேர்’ எனப் பாடிய கவிஞர் யார்?",
        "category": QuestionCategory.LITERATURE.value,
        "difficulty": QuestionDifficulty.EASY.value,
        "standard_class": 6,
        "page_number": 2,
        "correct_answer": "B",
        "explanation_ta": "6-ஆம் வகுப்பு தமிழ் இயல் 1 'இன்பத்தமிழ்' பாடலைப் பாடியவர் பாவேந்தர் பாரதிதாசன்.",
        "options": [("A", "பாரதியார்"), ("B", "பாரதிதாசன்"), ("C", "நாமக்கல் கவிஞர்"), ("D", "வாணிதாசன்")],
    },
    {
        "question_text_ta": "‘யாமறிந்த மொழிகளிலே தமிழ்மொழி போல் இனிதாவது எங்கும் காணோம்’ என்றவர் யார்?",
        "category": QuestionCategory.AUTHORS_WORKS.value,
        "difficulty": QuestionDifficulty.EASY.value,
        "standard_class": 6,
        "page_number": 5,
        "correct_answer": "A",
        "explanation_ta": "தமிழ் மொழியின் இனிமையைப் போற்றி இவ்வாறு பாடியவர் மகாகவி சுப்பிரமணிய பாரதியார்.",
        "options": [("A", "பாரதியார்"), ("B", "கம்பர்"), ("C", "இளங்கோவடிகள்"), ("D", "திருவள்ளுவர்")],
    },
    {
        "question_text_ta": "திருக்குறளில் உள்ள மொத்த அதிகாரங்கள் எத்தனை?",
        "category": QuestionCategory.LITERATURE.value,
        "difficulty": QuestionDifficulty.EASY.value,
        "standard_class": 6,
        "page_number": 18,
        "correct_answer": "C",
        "explanation_ta": "திருக்குறள் அறத்துப்பால் (38), பொருட்பால் (70), இன்பத்துப்பால் (25) என மொத்தம் 133 அதிகாரங்களைக் கொண்டது.",
        "options": [("A", "108"), ("B", "125"), ("C", "133"), ("D", "150")],
    },
    {
        "question_text_ta": "தமிழ் எழுத்துகளில் உயிர் எழுத்துகள் மொத்தம் எத்தனை?",
        "category": QuestionCategory.GRAMMAR.value,
        "difficulty": QuestionDifficulty.EASY.value,
        "standard_class": 6,
        "page_number": 21,
        "correct_answer": "B",
        "explanation_ta": "குறில் 5, நெடில் 7 என உயிர் எழுத்துகள் மொத்தம் 12 ஆகும்.",
        "options": [("A", "10"), ("B", "12"), ("C", "18"), ("D", "30")],
    },
    {
        "question_text_ta": "சிலப்பதிகாரத்தை இயற்றியவர் யார்?",
        "category": QuestionCategory.AUTHORS_WORKS.value,
        "difficulty": QuestionDifficulty.EASY.value,
        "standard_class": 6,
        "page_number": 28,
        "correct_answer": "D",
        "explanation_ta": "சிலப்பதிகாரம் எனும் முத்தமிழ்க் காப்பியத்தை இயற்றியவர் இளங்கோவடிகள்.",
        "options": [("A", "சீத்தலைச் சாத்தனார்"), ("B", "திருத்தக்கத் தேவர்"), ("C", "சேக்கிழார்"), ("D", "இளங்கோவடிகள்")],
    },
    {
        "question_text_ta": "‘வாய்மை எனப்படுவது யாதெனின்’ எனத் தொடங்கும் குறளில் வாய்மை என்பதன் பொருள் என்ன?",
        "category": QuestionCategory.VOCABULARY.value,
        "difficulty": QuestionDifficulty.MEDIUM.value,
        "standard_class": 7,
        "page_number": 14,
        "correct_answer": "A",
        "explanation_ta": "பிறருக்குத் தீங்கு தராத சொற்களைப் பேசுவதே வாய்மை (உண்மை) எனத் திருவள்ளுவர் கூறுகிறார்.",
        "options": [("A", "தீங்கு தராத சொல் பேசுதல்"), ("B", "வேகமாகப் பேசுதல்"), ("C", "மௌனமாக இருத்தல்"), ("D", "பாடல் பாடுதல்")],
    },
    {
        "question_text_ta": "பெயர்ச்சொல்லின் பொருளை வேறுபடுத்துவது எது?",
        "category": QuestionCategory.GRAMMAR.value,
        "difficulty": QuestionDifficulty.MEDIUM.value,
        "standard_class": 7,
        "page_number": 35,
        "correct_answer": "C",
        "explanation_ta": "பெயர்ச்சொல்லின் பொருளை வேறுபடுத்திக் காட்டுவது வேற்றுமை ஆகும்; தமிழ் இலக்கணத்தில் வேற்றுமை 8 வகைப்படும்.",
        "options": [("A", "வினையெச்சம்"), ("B", "உவமை"), ("C", "வேற்றுமை"), ("D", "பெயரெச்சம்")],
    },
    {
        "question_text_ta": "தமிழ் மொழியின் மிகப் பழமையான இலக்கண நூல் எது?",
        "category": QuestionCategory.TAMIL_HISTORY.value,
        "difficulty": QuestionDifficulty.EASY.value,
        "standard_class": 8,
        "page_number": 8,
        "correct_answer": "B",
        "explanation_ta": "தொல்காப்பியரால் இயற்றப்பட்ட தொல்காப்பியம் தமிழ் மொழியின் மிகப் பழமையான இலக்கண நூலாகும்.",
        "options": [("A", "நன்னூல்"), ("B", "தொல்காப்பியம்"), ("C", "வீரசோழியம்"), ("D", "அகத்தியம்")],
    },
    {
        "question_text_ta": "சொல்லின் முதலில் மட்டுமே வரும் எழுத்துகளில் ‘ஓரெழுத்து ஒருமொழி’ எத்தனை என நன்னூல் கூறுகிறது?",
        "category": QuestionCategory.GRAMMAR.value,
        "difficulty": QuestionDifficulty.MEDIUM.value,
        "standard_class": 8,
        "page_number": 42,
        "correct_answer": "C",
        "explanation_ta": "நன்னூல் ஆசிரியர் பவணந்தி முனிவர் தமிழில் 42 ஓரெழுத்து ஒருமொழிகள் உள்ளன எனக் குறிப்பிட்டுள்ளார்.",
        "options": [("A", "36"), ("B", "40"), ("C", "42"), ("D", "48")],
    },
    {
        "question_text_ta": "‘யாதும் ஊரே யாவரும் கேளிர்’ என்ற புறநானூற்றுப் பாடலைப் பாடியவர் யார்?",
        "category": QuestionCategory.LITERATURE.value,
        "difficulty": QuestionDifficulty.EASY.value,
        "standard_class": 9,
        "page_number": 12,
        "correct_answer": "A",
        "explanation_ta": "புறநானூற்றின் 192-ஆம் பாடலான 'யாதும் ஊரே யாவரும் கேளிர்' பாடலை இயற்றியவர் கணியன் பூங்குன்றனார்.",
        "options": [("A", "கணியன் பூங்குன்றனார்"), ("B", "கபிலர்"), ("C", "ஔவையார்"), ("D", "நக்கீரர்")],
    },
    {
        "question_text_ta": "‘பிரித்தெழுதுக’: செந்தமிழ்",
        "category": QuestionCategory.GRAMMAR.value,
        "difficulty": QuestionDifficulty.EASY.value,
        "standard_class": 10,
        "page_number": 6,
        "correct_answer": "B",
        "explanation_ta": "செம்மை + தமிழ் = செந்தமிழ் (பண்புத்தொகைப் புணர்ச்சி).",
        "options": [("A", "செம் + தமிழ்"), ("B", "செம்மை + தமிழ்"), ("C", "செந் + தமிழ்"), ("D", "சென் + தமிழ்")],
    },
    {
        "question_text_ta": "முல்லைப்பாட்டு எந்த இலக்கிய வகையைச் சேர்ந்தது?",
        "category": QuestionCategory.LITERARY_CONCEPTS.value,
        "difficulty": QuestionDifficulty.MEDIUM.value,
        "standard_class": 10,
        "page_number": 31,
        "correct_answer": "D",
        "explanation_ta": "நப்பூதனார் இயற்றிய முல்லைப்பாட்டு பத்துப்பாட்டு நூல்களுள் ஒன்றாகும் (சங்க அக இலக்கியம்).",
        "options": [("A", "எட்டுத்தொகை"), ("B", "பதினெண்கீழ்க்கணக்கு"), ("C", "ஐம்பெருங்காப்பியம்"), ("D", "பத்துப்பாட்டு")],
    },
    {
        "question_text_ta": "‘தென்னிந்தியாவின் ஏதென்ஸ்’ என அழைக்கப்படும் நகரம் எது? (TNPSC PYQ)",
        "category": QuestionCategory.PREVIOUS_YEAR.value,
        "difficulty": QuestionDifficulty.EASY.value,
        "standard_class": 8,
        "page_number": 60,
        "correct_answer": "C",
        "explanation_ta": "சங்கம் வளர்த்த மதுரை மாநகரம் 'தென்னிந்தியாவின் ஏதென்ஸ்' என அழைக்கப்படுகிறது.",
        "options": [("A", "காஞ்சிபுரம்"), ("B", "தஞ்சாவூர்"), ("C", "மதுரை"), ("D", "திருச்சி")],
    },
    {
        "question_text_ta": "உலகத் தாய்மொழி நாள் எப்போது கொண்டாடப்படுகிறது? (TNPSC PYQ)",
        "category": QuestionCategory.PREVIOUS_YEAR.value,
        "difficulty": QuestionDifficulty.MEDIUM.value,
        "standard_class": 9,
        "page_number": 20,
        "correct_answer": "B",
        "explanation_ta": "யுனெஸ்கோ அறிவிப்பின்படி பிப்ரவரி 21 உலகத் தாய்மொழி நாளாகக் கொண்டாடப்படுகிறது.",
        "options": [("A", "ஜனவரி 26"), ("B", "பிப்ரவரி 21"), ("C", "மார்ச் 8"), ("D", "ஏப்ரல் 14")],
    },
    {
        "question_text_ta": "‘கல்லாதவரும் நனிநல்லர் கற்றார் முன் சொல்லாதிருக்கப் பெறின்’ — இக்குறளில் ‘நனி’ என்பதன் பொருள்?",
        "category": QuestionCategory.VOCABULARY.value,
        "difficulty": QuestionDifficulty.MEDIUM.value,
        "standard_class": 10,
        "page_number": 52,
        "correct_answer": "A",
        "explanation_ta": "‘நனி’ என்பது மிகுதி (மிகவும்) எனப் பொருள்படும் உரிச்சொல்லாகும்.",
        "options": [("A", "மிகவும்"), ("B", "சிறிது"), ("C", "விரைவாக"), ("D", "அமைதியாக")],
    },
]


def seed_starter_content() -> None:
    with SessionLocal() as db:
        seed_default_accounts(db)
        admin = db.scalar(select(User).where(User.role == UserRole.ADMIN.value))
        if not admin:
            raise RuntimeError("Admin user not found")

        books_by_class = {
            b.standard_class: b
            for b in db.scalars(select(Textbook).order_by(Textbook.id.asc()))
        }
        chapters_by_book: dict[int, list[TextbookChapter]] = {}
        for ch in db.scalars(select(TextbookChapter).order_by(TextbookChapter.chapter_number.asc())):
            chapters_by_book.setdefault(ch.textbook_id, []).append(ch)

        existing_texts = set(db.scalars(select(Question.question_text_ta)))
        created_questions: list[Question] = []

        for item in STARTER_QUESTIONS:
            if item["question_text_ta"] in existing_texts:
                continue
            book = books_by_class.get(item["standard_class"])
            chap_id = None
            if book and book.id in chapters_by_book and chapters_by_book[book.id]:
                chap_id = chapters_by_book[book.id][0].id

            q = Question(
                question_text_ta=item["question_text_ta"],
                category=item["category"],
                difficulty=item["difficulty"],
                question_format=QuestionFormat.MCQ.value,
                correct_answer=item["correct_answer"],
                explanation_ta=item["explanation_ta"],
                source_type=DocumentSourceType.TEXTBOOK.value,
                textbook_id=book.id if book else None,
                chapter_id=chap_id,
                standard_class=item["standard_class"],
                page_number=item["page_number"],
                is_ai_generated=False,
                verification_status=VerificationStatus.PUBLISHED.value,
                created_by=admin.id,
                reviewed_by=admin.id,
            )
            db.add(q)
            db.flush()

            for idx, (label, text) in enumerate(item["options"], start=1):
                db.add(
                    QuestionOption(
                        question_id=q.id,
                        option_label=label,
                        option_text_ta=text,
                        is_correct=(label == item["correct_answer"]),
                        display_order=idx,
                    )
                )
            created_questions.append(q)

        db.commit()

        published_qs = list(
            db.scalars(
                select(Question)
                .where(Question.verification_status == VerificationStatus.PUBLISHED.value)
                .order_by(Question.id.asc())
            )
        )
        existing_mock_titles = set(db.scalars(select(MockTest.title_ta)))

        starter_mocks = [
            (
                "TNPSC பொதுத் தமிழ் மாதிரித் தேர்வு - 1 (6–10 வகுப்பு)",
                "6 முதல் 10-ஆம் வகுப்பு தமிழ் பாடநூல்களின் அடிப்படையிலான மாதிரித் தேர்வு.",
                MockTestCategory.FULL_LENGTH.value,
                published_qs[:10],
                15,
            ),
            (
                "TNPSC இலக்கணம் & இலக்கியம் விரைவுத் தேர்வு",
                "இலக்கணம், இலக்கியம் மற்றும் முந்தைய ஆண்டு வினாக்கள் தொகுப்பு.",
                MockTestCategory.SUBJECT.value,
                published_qs[:6],
                10,
            ),
        ]

        for title, desc, cat, q_subset, mins in starter_mocks:
            if title in existing_mock_titles or not q_subset:
                continue
            mt = MockTest(
                title_ta=title,
                description_ta=desc,
                test_category=cat,
                total_questions=len(q_subset),
                max_marks=round(len(q_subset) * 1.5, 2),
                duration_minutes=mins,
                marks_per_question=1.5,
                negative_marks_per_wrong=0.0,
                is_published=True,
                created_by=admin.id,
            )
            db.add(mt)
            db.flush()
            for idx, q in enumerate(q_subset, start=1):
                db.add(MockTestQuestion(mock_test_id=mt.id, question_id=q.id, question_order=idx))

        db.commit()
        print(f"Seeded {len(created_questions)} new questions; total published={len(published_qs)}.")


if __name__ == "__main__":
    seed_starter_content()
