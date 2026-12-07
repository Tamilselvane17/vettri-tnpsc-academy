from enum import StrEnum


class UserRole(StrEnum):
    STUDENT = "student"
    ADMIN = "admin"


class PreferredLanguage(StrEnum):
    TA = "ta"
    EN = "en"


class ProcessingStatus(StrEnum):
    UPLOADED = "uploaded"
    EXTRACTING = "extracting"
    CHUNKING = "chunking"
    EMBEDDING = "embedding"
    READY = "ready"
    FAILED = "failed"


class DocumentSourceType(StrEnum):
    TEXTBOOK = "textbook"
    QUESTION_PAPER = "question_paper"
    MANUAL = "manual"


class ExtractionMethod(StrEnum):
    PYMUPDF = "pymupdf"
    OCR = "ocr"


class QuestionCategory(StrEnum):
    GRAMMAR = "grammar"
    LITERATURE = "literature"
    AUTHORS_WORKS = "authors_works"
    TAMIL_HISTORY = "tamil_history"
    LITERARY_CONCEPTS = "literary_concepts"
    VOCABULARY = "vocabulary"
    PREVIOUS_YEAR = "previous_year"


class QuestionDifficulty(StrEnum):
    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"


class QuestionFormat(StrEnum):
    MCQ = "mcq"
    FILL_BLANK = "fill_blank"
    MATCH_FOLLOWING = "match_following"
    TRUE_FALSE = "true_false"


class VerificationStatus(StrEnum):
    PENDING_REVIEW = "pending_review"
    APPROVED = "approved"
    REJECTED = "rejected"
    PUBLISHED = "published"


class MockTestCategory(StrEnum):
    CHAPTER = "chapter"
    CLASS = "class"
    PREVIOUS_YEAR = "previous_year"
    SUBJECT = "subject"
    FULL_LENGTH = "full_length"
    CUSTOM = "custom"


class PracticeMode(StrEnum):
    DAILY_10 = "daily_10"
    DAILY_20 = "daily_20"
    CHAPTER = "chapter"
    RANDOM = "random"
    WEAK_TOPIC = "weak_topic"
    PREVIOUS_YEAR = "previous_year"


class TestAttemptStatus(StrEnum):
    IN_PROGRESS = "in_progress"
    SUBMITTED = "submitted"
    AUTO_SUBMITTED = "auto_submitted"


class RevisionSourceReason(StrEnum):
    WRONG_ANSWER = "wrong_answer"
    DIFFICULT = "difficult"
    CHAPTER_REVISION = "chapter_revision"


class StudyTaskType(StrEnum):
    CHAPTER_STUDY = "chapter_study"
    DAILY_PRACTICE = "daily_practice"
    MOCK_TEST = "mock_test"
    REVISION = "revision"


class AchievementCategory(StrEnum):
    STREAK = "streak"
    CONSISTENCY = "consistency"
    ACCURACY = "accuracy"
    MILESTONE = "milestone"


class ReportStatus(StrEnum):
    OPEN = "open"
    RESOLVED = "resolved"
    DISMISSED = "dismissed"
