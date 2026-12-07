# தமிழ் TNPSC Academy — System Architecture

> **Tagline:** படி | பயிற்சி செய் | முன்னேறு | வெற்றி பெறு

## 1. Folder Structure

```text
tamil-tnpsc-academy/
├── backend/
│   ├── alembic/                 # Database migrations (PostgreSQL & SQLite compatible)
│   ├── app/
│   │   ├── api/v1/              # Versioned REST API routers
│   │   ├── core/                # Settings, JWT security, rate limiting, logging
│   │   ├── db/                  # SQLAlchemy engine, session, base, seed utilities
│   │   ├── models/              # Normalized SQLAlchemy 2.0 ORM models (21 tables)
│   │   ├── schemas/             # Pydantic v2 request/response schemas
│   │   └── services/            # PDF/OCR extraction, RAG embeddings, AI question gen
│   ├── tests/                   # Pytest unit & integration tests
│   ├── .env.example
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/                 # Typed API client
│   │   ├── components/          # Reusable UI components & layouts
│   │   ├── context/             # Auth & i18n (Tamil/English) context
│   │   ├── pages/               # Student & Admin views
│   │   └── types/               # TypeScript interfaces
│   └── package.json
├── storage/                     # Private controlled-access document & backup storage
│   ├── textbooks/
│   ├── question_papers/
│   └── backups/
└── docs/
    └── ARCHITECTURE.md
```

## 2. Database Architecture (21 Normalized Tables)

All tables use explicit primary keys, indexed foreign keys, and UTC timestamps (`created_at`, `updated_at`), designed to work seamlessly on PostgreSQL (production) and SQLite (local fallback when `DATABASE_URL` is unset).

| Domain | Tables |
| :--- | :--- |
| **Users & Profiles** | `users`, `student_profiles` |
| **Digital Library & RAG** | `textbooks`, `textbook_chapters`, `question_papers`, `document_chunks`, `embeddings`, `ai_generation_logs` |
| **Question Bank** | `questions`, `question_options` |
| **Mock Tests & Practice** | `mock_tests`, `mock_test_questions`, `test_attempts`, `student_answers`, `practice_sessions` |
| **Revision & Study Planner** | `bookmarks`, `revision_items`, `study_plans`, `daily_progress` |
| **Gamification** | `achievements`, `leaderboard` |

## 3. Security & Copyright Controls

- **Private Document Storage**: Uploaded textbook PDFs and question papers are stored outside static web roots and streamed only via authenticated, role-checked endpoints.
- **No Hallucinated Sources**: AI-generated questions store `source_chunk_id`, `textbook_id`/`question_paper_id`, `chapter_id`, `page_number`, and `verification_status` (`pending_review`, `approved`, `rejected`, `published`). Unverified questions are routed to admin review instead of auto-publishing.
- **Role-Based Access Control (RBAC)**: Strict separation between `student` and `admin` roles at FastAPI dependency level.
- **Secret Isolation**: Gemini API keys and JWT signing secrets live strictly in backend `.env` configuration.
