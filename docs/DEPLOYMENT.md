# Free Public Hosting Guide — தமிழ் TNPSC Academy

Just like **ResumeBuilder**, you can host **தமிழ் TNPSC Academy** for **free** using **Cloudflare Pages / Netlify + Supabase PostgreSQL**, plus a free Python backend (since AI question generation, `GEMINI_API_KEY` protection, and PDF/OCR processing run securely on FastAPI).

---

## Method 1: 100% Free Cloud Stack (Cloudflare Pages / Netlify + Supabase + Free Backend)

### Step 1: Free PostgreSQL Database (Supabase)
1. Create a free project at [supabase.com](https://supabase.com) (no credit card required).
2. Go to **Project Settings → Database → Connection string (URI / Session pooler)**.
3. Copy the PostgreSQL URL (`postgresql://postgres....`).
   - Our backend automatically converts `postgresql://` to `postgresql+psycopg://` and runs Alembic migrations on startup.

### Step 2: Free Backend (Hugging Face Spaces Docker — Free, No Credit Card, 16 GB RAM)
1. Create a free **Docker Space** at [huggingface.co/spaces](https://huggingface.co/spaces).
2. Push this project (or `Dockerfile` + `backend/` + `frontend/`) to the Space.
3. In **Space Settings → Variables and Secrets**:
   - **Secret `DATABASE_URL`**: Your Supabase PostgreSQL URI
   - **Secret `SECRET_KEY`**: A long random string
   - **Secret `GEMINI_API_KEY`**: Your Google Gemini API key
   - **Variable `PORT`**: `7860` (standard HF Spaces port)
   - **Variable `CORS_ORIGINS`**: Your Cloudflare Pages / Netlify URL (e.g., `https://tamil-tnpsc.pages.dev`)
4. Your backend API will be live at `https://<username>-<space>.hf.space` (or serve the whole app directly from that single URL!).

*(Alternative free backends: **Render Free Web Service** or **Koyeb Free** with `DATABASE_URL` pointing to Supabase — note that free tiers without a paid disk reset local files on sleep, so keep persistent data in Supabase PostgreSQL).*

### Step 3: Free Frontend on Cloudflare Pages (Recommended) or Netlify
`frontend/public/_redirects` (`/* /index.html 200`) is included so all React routes (`/dashboard`, `/library`, `/practice`, `/mock-tests`, `/admin/documents`) work on page refresh.

#### Option A: Cloudflare Pages
1. Push `tamil-tnpsc-academy` to GitHub.
2. Open **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
3. Configure:
   - **Root directory:** `frontend`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Add environment variable:
   - `VITE_API_BASE_URL` = `https://<your-backend-url>/api/v1`
5. Click **Save and Deploy**.

#### Option B: Netlify (GitHub or Drag-and-Drop `dist`)
1. Either connect GitHub (`Base directory: frontend`, `Build command: npm run build`, `Publish directory: frontend/dist`), **OR** run `npm run build` locally with `VITE_API_BASE_URL` set in `frontend/.env.production` and drag-and-drop `frontend/dist` into Netlify Drop.

---

## Method 2: Instant Free Public URL from Your Laptop (Cloudflare Quick Tunnel)

Because FastAPI now serves the compiled React frontend (`frontend/dist`) directly on port `8000`:
1. Build the frontend:
   ```powershell
   cd C:\Users\USER\.gemini\antigravity\scratch\tamil-tnpsc-academy\frontend
   npm run build
   ```
2. Start the backend in production mode:
   ```powershell
   cd C:\Users\USER\.gemini\antigravity\scratch\tamil-tnpsc-academy\backend
   $env:ENVIRONMENT="production"
   .\.venv\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 8000
   ```
3. Expose it publicly with **Cloudflare Tunnel** (`winget install Cloudflare.cloudflared`):
   ```powershell
   cloudflared tunnel --url http://127.0.0.1:8000
   ```
   You immediately get a live public `https://*.trycloudflare.com` link with full local PDF storage and database persistence.

---

## Pre-Launch Security Checklist
1. Change the seeded admin password (`admin@tamiltnpsc.academy` / `Admin@12345`) immediately after first login.
2. Never put `GEMINI_API_KEY` in frontend env vars (`VITE_*`); keep it strictly in backend environment secrets.
3. Set `ENVIRONMENT=production` and a strong `SECRET_KEY`.
