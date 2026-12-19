export type UserRole = "student" | "admin";
export type PreferredLanguage = "ta" | "en";

export interface StudentProfile {
  target_exam: string;
  daily_study_goal_minutes: number;
  daily_question_goal: number;
  preparation_start_date: string;
  preferred_language: PreferredLanguage;
  current_streak: number;
  longest_streak: number;
  total_points: number;
  total_study_minutes: number;
  last_activity_date: string | null;
}

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  totp_enabled?: boolean;
  last_login_at: string | null;
  created_at: string;
  student_profile: StudentProfile | null;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  user: User;
}

export interface TextbookChapter {
  id: number;
  textbook_id: number;
  chapter_number: number;
  title_ta: string;
  title_en: string | null;
  unit_name: string | null;
  start_page: number;
  end_page: number;
  summary_ta: string | null;
}

export interface Textbook {
  id: number;
  title_ta: string;
  title_en: string | null;
  standard_class: number;
  subject: string;
  term: string | null;
  academic_year: string | null;
  file_name: string;
  file_size_bytes: number;
  total_pages: number;
  processing_status: string;
  processing_error: string | null;
  is_authorized: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  chapters: TextbookChapter[];
  chunk_count: number;
  has_pdf_file?: boolean;
}

export interface QuestionPaper {
  id: number;
  title_ta: string;
  title_en: string | null;
  exam_name: string;
  exam_year: number;
  paper_code: string | null;
  file_name: string;
  file_size_bytes: number;
  total_pages: number;
  processing_status: string;
  processing_error: string | null;
  is_authorized: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  chunk_count: number;
  has_pdf_file?: boolean;
}

export interface ChunkSearchHit {
  chunk_id: number;
  source_type: "textbook" | "question_paper";
  document_id: number;
  document_title_ta: string;
  standard_class: number | null;
  exam_year: number | null;
  chapter_id: number | null;
  chapter_title_ta: string | null;
  page_number: number;
  extraction_method: string;
  snippet: string;
  score: number;
}
