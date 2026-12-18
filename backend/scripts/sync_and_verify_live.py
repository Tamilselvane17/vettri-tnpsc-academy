"""Post-deploy live sync, coverage fill, latency benchmark, and verification script.

Reads credentials from environment variables (never hardcoded):
  - TNPSC_ADMIN_PASSWORD (current admin password)
  - NEW_ADMIN_PASSWORD   (optional new admin password for /auth/change-password)
  - TNPSC_STUDENT_PASSWORD (optional student password for live endpoint checks)
"""

import argparse
from collections import Counter
from datetime import datetime, timezone
import getpass
import json
import os
from pathlib import Path
import statistics
import sys
import time

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.models.enums import MockTestCategory  # noqa: E402


def _percentile(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, int(round((pct / 100.0) * (len(ordered) - 1)))))
    return round(ordered[idx], 3)


def _backup_live_state(client: httpx.Client, base: str, headers: dict, backup_dir: Path) -> None:
    backup_dir.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    snapshot = {
        "exported_at": ts,
        "textbooks": client.get(f"{base}/library/textbooks", headers=headers).json(),
        "question_papers": client.get(f"{base}/library/question-papers", headers=headers).json(),
        "questions_published": client.get(f"{base}/questions?verification_status=published&limit=200", headers=headers).json(),
        "questions_pending": client.get(f"{base}/questions?verification_status=pending_review&limit=200", headers=headers).json(),
        "mock_tests": client.get(f"{base}/mock-tests", headers=headers).json(),
    }
    out = backup_dir / f"live_backup_{ts}.json"
    out.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[BACKUP] Saved live snapshot to {out}")


def _benchmark_search(client: httpx.Client, base: str, headers: dict) -> dict:
    queries = [
        "திருக்குறள்",
        "இலக்கணம்",
        "புறநானூறு",
        "பாரதியார்",
        "தொல்காப்பியம்",
        "வேற்றுமை",
        "சிலப்பதிகாரம்",
        "தமிழ்",
        "பழமொழி",
        "நற்றிணை",
    ]
    latencies: list[float] = []
    hits_summary: dict[str, int] = {}
    for q in queries:
        t0 = time.perf_counter()
        res = client.get(f"{base}/library/search", params={"q": q, "limit": 10}, headers=headers)
        elapsed = time.perf_counter() - t0
        latencies.append(elapsed)
        hits_summary[q] = res.json().get("total_hits", 0) if res.status_code == 200 else -1

    p50 = round(statistics.median(latencies), 3)
    p95 = _percentile(latencies, 95)
    print(f"[SEARCH BENCH] 10 queries: p50={p50}s, p95={p95}s, hits={hits_summary}")
    return {"p50": p50, "p95": p95, "hits": hits_summary}


def _validate_generated_question(q: dict) -> bool:
    opts = q.get("options") or []
    ans = (q.get("correct_answer") or "").strip()
    labels = {o.get("option_label", "").strip() for o in opts}
    return bool(
        q.get("question_text_ta")
        and len(opts) == 4
        and ans in labels
        and q.get("explanation_ta")
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync, audit, populate, and verify live Tamil TNPSC Academy")
    parser.add_argument("--api-url", default="https://vettri-tnpsc-academy.onrender.com/api/v1")
    parser.add_argument("--admin-email", default="admin@tamiltnpsc.academy")
    parser.add_argument("--student-email", default="student@tamiltnpsc.academy")
    parser.add_argument("--min-per-chapter", type=int, default=5)
    parser.add_argument("--ocr-json", default="")
    parser.add_argument("--skip-generate", action="store_true")
    args = parser.parse_args()

    admin_password = os.environ.get("TNPSC_ADMIN_PASSWORD") or getpass.getpass("Current admin password: ")
    new_admin_password = os.environ.get("NEW_ADMIN_PASSWORD", "").strip()
    student_password = os.environ.get("TNPSC_STUDENT_PASSWORD", "").strip()
    base = args.api_url.rstrip("/")

    with httpx.Client(timeout=120.0) as client:
        health = client.get(f"{base}/health")
        if health.status_code != 200:
            print(f"[BLOCKED] Backend health returned {health.status_code}: {health.text[:200]}")
            return 2

        login_res = client.post(
            f"{base}/auth/login",
            json={"email": args.admin_email, "password": admin_password},
        )
        if login_res.status_code != 200:
            print(f"[ERROR] Admin login failed ({login_res.status_code})")
            return 1
        hdrs = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

        # 1. Backup before writes
        backup_dir = Path(__file__).resolve().parents[2] / "storage" / "backups"
        _backup_live_state(client, base, hdrs, backup_dir)

        # 2. Optional OCR upload from 300 DPI JSON
        if args.ocr_json and Path(args.ocr_json).is_file():
            items = json.loads(Path(args.ocr_json).read_text(encoding="utf-8"))
            for item in items:
                doc_payload = {
                    **item["meta"],
                    "file_name": item["file_name"],
                    "file_size_bytes": item["file_size_bytes"],
                    "file_hash_sha256": item["file_hash_sha256"],
                    "total_pages": item["total_pages"],
                    "chapters": [],
                }
                reg = client.post(f"{base}/library/ingest-extracted", headers=hdrs, json=doc_payload)
                reg.raise_for_status()
                doc_id = reg.json()["document_id"]
                chunks = item["chunks"]
                for i in range(0, len(chunks), 60):
                    batch = chunks[i : i + 60]
                    client.post(
                        f"{base}/library/ingest-chunks-batch",
                        headers=hdrs,
                        json={
                            "source_type": "question_paper",
                            "document_id": doc_id,
                            "finalize_ready": (i + 60) >= len(chunks),
                            "chunks": batch,
                        },
                    ).raise_for_status()
                print(f"[OCR UPLOADED] {item['file_name']} -> id={doc_id}, chunks={len(chunks)}")

        # 3. Search latency benchmark
        _benchmark_search(client, base, hdrs)

        # 4. Chapter-level coverage report & question generation
        books = client.get(f"{base}/library/textbooks", headers=hdrs).json()
        pub_qs = client.get(f"{base}/questions?verification_status=published&limit=200", headers=hdrs).json()
        ch_counts = Counter(q.get("chapter_id") for q in pub_qs if q.get("chapter_id"))

        gaps = []
        for b in books:
            for ch in b.get("chapters") or []:
                cnt = ch_counts.get(ch["id"], 0)
                if cnt < args.min_per_chapter:
                    gaps.append((b, ch, args.min_per_chapter - cnt))
        print(f"[COVERAGE] Chapters below {args.min_per_chapter} questions: {len(gaps)}")

        if not args.skip_generate:
            for idx, (b, ch, needed) in enumerate(gaps, start=1):
                payload = {
                    "textbook_id": b["id"],
                    "chapter_id": ch["id"],
                    "topic_query": ch["title_ta"],
                    "category": "grammar" if idx % 2 == 0 else "literature",
                    "difficulty": "easy" if b["standard_class"] <= 7 else "medium",
                    "question_format": "mcq",
                    "count": needed,
                }
                res = client.post(f"{base}/questions/generate", headers=hdrs, json=payload)
                if res.status_code != 200:
                    print(f"[GEN SKIP] Ch.{ch['chapter_number']} (id={ch['id']}): {res.status_code}")
                    continue
                published = 0
                for q in res.json().get("questions", []):
                    if _validate_generated_question(q):
                        rev = client.post(
                            f"{base}/questions/{q['id']}/review",
                            headers=hdrs,
                            json={"status": "published"},
                        )
                        if rev.status_code == 200:
                            published += 1
                print(f"[GEN OK] Class {b['standard_class']} Ch.{ch['chapter_number']}: published={published}/{needed}")

        # 5. Ensure chapter/class mock tests exist using valid MockTestCategory enums
        pub_qs = client.get(f"{base}/questions?verification_status=published&limit=200", headers=hdrs).json()
        existing_mocks = {m["title_ta"] for m in client.get(f"{base}/mock-tests", headers=hdrs).json()}
        for std_cls in (6, 7, 8, 9, 10):
            cls_ids = [q["id"] for q in pub_qs if q.get("standard_class") == std_cls][:20]
            title = f"{std_cls}-ஆம் வகுப்பு தமிழ் முழுப் பயிற்சித் தேர்வு"
            if len(cls_ids) >= 10 and title not in existing_mocks:
                client.post(
                    f"{base}/mock-tests",
                    headers=hdrs,
                    json={
                        "title_ta": title,
                        "test_category": MockTestCategory.CLASS.value,
                        "standard_class": std_cls,
                        "total_questions": len(cls_ids),
                        "duration_minutes": len(cls_ids),
                        "marks_per_question": 1.5,
                        "negative_marks_per_wrong": 0.0,
                        "question_ids": cls_ids,
                        "is_published": True,
                    },
                )

        # 6. Admin password rotation via env var
        if new_admin_password:
            chg = client.post(
                f"{base}/auth/change-password",
                headers=hdrs,
                json={"current_password": admin_password, "new_password": new_admin_password},
            )
            chg.raise_for_status()
            old_check = client.post(
                f"{base}/auth/login",
                json={"email": args.admin_email, "password": admin_password},
            )
            if old_check.status_code == 401:
                print("[SECURITY] Admin password updated; old password confirmed rejected (401).")
            else:
                print(f"[SECURITY WARN] Old password login returned {old_check.status_code}")
        else:
            print("[SECURITY] NEW_ADMIN_PASSWORD not set; skipping admin password change.")

        # 7. Student endpoint checks
        if student_password:
            stu_res = client.post(
                f"{base}/auth/login",
                json={"email": args.student_email, "password": student_password},
            )
            stu_res.raise_for_status()
            stu_hdrs = {"Authorization": f"Bearer {stu_res.json()['access_token']}"}
            for ep in ("/dashboard/summary", "/library/search?q=திருக்குறள்", "/gamification/leaderboard"):
                r = client.get(f"{base}{ep}", headers=stu_hdrs)
                print(f"[VERIFY] GET {ep} -> {r.status_code}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
