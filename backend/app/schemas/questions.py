from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field

from app.models.enums import (
    DocumentSourceType,
    QuestionCategory,
    QuestionDifficulty,
    QuestionFormat,
    VerificationStatus,
)


class QuestionOptionIn(BaseModel):
    option_label: str = Field(..., min_length=1, max_length=10)
    option_text_ta: str = Field(..., min_length=1)
    option_text_en: Optional[str] = None
    is_correct: bool = False
    display_order: int = 1


class QuestionOptionOut(BaseModel):
    id: int
    option_label: str
    option_text_ta: str
    option_text_en: Optional[str] = None
    is_correct: bool
    display_order: int

    model_config = {"from_attributes": True}


class QuestionOptionStudentOut(BaseModel):
    id: int
    option_label: str
    option_text_ta: str
    option_text_en: Optional[str] = None
    display_order: int

    model_config = {"from_attributes": True}


class QuestionCreate(BaseModel):
    question_text_ta: str = Field(..., min_length=5)
    question_text_en: Optional[str] = None
    category: QuestionCategory = QuestionCategory.LITERATURE
    difficulty: QuestionDifficulty = QuestionDifficulty.MEDIUM
    question_format: QuestionFormat = QuestionFormat.MCQ
    correct_answer: str = Field(..., min_length=1, max_length=500)
    explanation_ta: str = Field(..., min_length=3)
    source_type: DocumentSourceType = DocumentSourceType.TEXTBOOK
    textbook_id: Optional[int] = None
    chapter_id: Optional[int] = None
    question_paper_id: Optional[int] = None
    source_chunk_id: Optional[int] = None
    standard_class: Optional[int] = Field(default=None, ge=6, le=10)
    page_number: Optional[int] = Field(default=None, ge=1)
    exam_year: Optional[int] = Field(default=None, ge=2000, le=2035)
    publish_immediately: bool = False
    options: list[QuestionOptionIn] = []


class QuestionUpdate(BaseModel):
    question_text_ta: Optional[str] = None
    question_text_en: Optional[str] = None
    category: Optional[QuestionCategory] = None
    difficulty: Optional[QuestionDifficulty] = None
    question_format: Optional[QuestionFormat] = None
    correct_answer: Optional[str] = None
    explanation_ta: Optional[str] = None
    standard_class: Optional[int] = Field(default=None, ge=6, le=10)
    chapter_id: Optional[int] = None
    page_number: Optional[int] = Field(default=None, ge=1)
    review_notes: Optional[str] = None
    options: Optional[list[QuestionOptionIn]] = None


class QuestionReviewAction(BaseModel):
    status: VerificationStatus
    review_notes: Optional[str] = None


class BulkQuestionReviewRequest(BaseModel):
    question_ids: list[int] = Field(..., min_length=1, max_length=200)
    status: VerificationStatus
    review_notes: Optional[str] = None


class QuestionOut(BaseModel):
    id: int
    question_text_ta: str
    question_text_en: Optional[str] = None
    category: str
    difficulty: str
    question_format: str
    correct_answer: str
    explanation_ta: str
    source_type: str
    textbook_id: Optional[int] = None
    chapter_id: Optional[int] = None
    question_paper_id: Optional[int] = None
    source_chunk_id: Optional[int] = None
    standard_class: Optional[int] = None
    page_number: Optional[int] = None
    exam_year: Optional[int] = None
    is_ai_generated: bool
    verification_status: str
    review_notes: Optional[str] = None
    reported_error_count: int
    created_at: datetime
    options: list[QuestionOptionOut] = []
    source_title_ta: Optional[str] = None
    chapter_title_ta: Optional[str] = None

    model_config = {"from_attributes": True}


class GenerateQuestionsRequest(BaseModel):
    textbook_id: Optional[int] = None
    chapter_id: Optional[int] = None
    question_paper_id: Optional[int] = None
    topic_query: Optional[str] = Field(default=None, max_length=200)
    category: QuestionCategory = QuestionCategory.LITERATURE
    difficulty: QuestionDifficulty = QuestionDifficulty.MEDIUM
    question_format: QuestionFormat = QuestionFormat.MCQ
    count: int = Field(default=5, ge=1, le=15)


class AIGenerationLogOut(BaseModel):
    id: int
    category: str
    difficulty: str
    question_format: str
    requested_count: int
    generated_count: int
    flagged_for_review_count: int
    model_name: str
    status: str
    error_message: Optional[str] = None
    duration_ms: Optional[int] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class QuestionReportCreate(BaseModel):
    reason_ta: str = Field(..., min_length=5, max_length=1000)


class QuestionReportOut(BaseModel):
    id: int
    question_id: int
    reported_by: int
    reason_ta: str
    status: str
    admin_resolution_note: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ResolveReportRequest(BaseModel):
    status: str = Field(..., pattern="^(resolved|dismissed)$")
    admin_resolution_note: Optional[str] = None
