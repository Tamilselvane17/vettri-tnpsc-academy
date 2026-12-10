# தமிழ் TNPSC Academy

**படி | பயிற்சி செய் | முன்னேறு | வெற்றி பெறு**

An AI-powered TNPSC Tamil learning platform built with **FastAPI**, **SQLAlchemy + Alembic** (PostgreSQL-ready with local SQLite fallback), **React + TypeScript + Tailwind CSS**, and **PyMuPDF / Tesseract OCR + Gemini RAG**.

## Implemented Features (Phases 1–6)

1. **Project Architecture & Normalized Database (22 Tables)**:
   - `users`, `student_profiles`, `textbooks`, `textbook_chapters`, `question_papers`, `questions`, `question_options`, `question_reports`, `mock_tests`, `mock_test_questions`, `test_attempts`, `student_answers`, `practice_sessions`, `bookmarks`, `revision_items`, `study_plans`, `daily_progress`, `achievements`, `leaderboard`, `document_chunks`, `embeddings`, `ai_generation_logs`
2. **Authentication, RBAC & Responsive Tamil UI**:
   - JWT + bcrypt auth, student registration, login/logout, forgot/reset password, role-based access (`student`, `admin`), Tamil/English toggle, `Noto Sans Tamil` typography
3. **Digital Library & Admin Document Pipeline**:
   - Drag-and-drop PDF upload with progress indicator, replace/delete, private controlled-access PDF preview, PyMuPDF + `pytesseract` OCR fallback, Tamil chapter detection, chunking, and vector/keyword search
4. **Grounded AI Question Generation & Review Workflow**:
   - RAG-grounded Gemini question generator citing exact `source_chunk_id` and `page_number`, staging AI questions in `pending_review` for Admin approval/editing/publishing, plus student error reporting
5. **Daily Practice & Configurable Mock Test Engine**:
   - Daily 10/20 challenges, chapter/random/weak-topic/PYQ practice, timed mock test simulator with live countdown, question palette, mark-for-review, save-and-continue, negative marking, and auto-submit on expiry
6. **AI Performance Analysis, Revision Centre, Study Planner & Gamification**:
   - Real-metric Tamil study recommendations, category/chapter accuracy & mock score trend charts, wrong-answer notebook, spaced repetition, interactive flashcards, study session timer, daily checklist, achievement badges, and weekly leaderboard

## Quick Start

### 1. Backend
```powershell
cd backend
copy .env.example .env   # optionally set DATABASE_URL and GEMINI_API_KEY
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

### 2. Frontend
```powershell
cd frontend
npm run dev
```

### Default Seeded Accounts
- **Admin:** `admin@tamiltnpsc.academy` (local development only; the live site's admin password has been changed and is not published)
- **Student:** `student@tamiltnpsc.academy` / `Student@12345`
