"""Ingest Tamil textbooks and previous-year question papers from a local folder
into a running தமிழ் TNPSC Academy backend (local or https://vettri-tnpsc-academy.onrender.com).

Usage:
    python scripts/ingest_tnpsc_folder.py --api-url https://vettri-tnpsc-academy.onrender.com/api/v1 --email admin@tamiltnpsc.academy

The admin password is read from the TNPSC_ADMIN_PASSWORD environment variable,
or asked for securely at the prompt. Never write it in this file.
"""

import argparse
import getpass
import os
from pathlib import Path
import re
import sys

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.services.pdf_processor import (  # noqa: E402
    _tesseract_available,
    compute_sha256,
    detect_chapter_boundaries,
    extract_pdf_pages,
    split_text_into_chunks,
)


def classify_pdf(file_name: str) -> dict | None:
    lower = file_name.lower()
    if "_11zon" in lower and ("class_7" in lower or "10th-std" in lower):
        # Skip duplicate compressed scan when full Unicode edition exists
        return None

    if "group-4" in lower or "group_4" in lower:
        year_match = re.search(r"(20\d{2})", file_name)
        year = int(year_match.group(1)) if year_match else 2024
        return {
            "source_type": "question_paper",
            "title_ta": f"TNPSC Group IV {year} பொதுத் தமிழ் வினாத்தாள்",
            "title_en": f"TNPSC Group IV {year} General Tamil Question Paper",
            "exam_name": "TNPSC Group IV",
            "exam_year": year,
        }

    cls_match = re.search(r"(?:class[_\s-]*|book[_\s-]*)(\d{1,2})(?:th)?", lower)
    std_class = int(cls_match.group(1)) if cls_match else 6
    if not (6 <= std_class <= 10):
        std_class = 6

    if "term-1" in lower or "term_1" in lower:
        term = "Term 1"
    elif "term-2" in lower or "term_2" in lower:
        term = "Term 2"
    elif "term-3" in lower or "term_3" in lower:
        term = "Term 3"
    else:
        term = "Full Book"
    edition = "Old" if lower.startswith("old-") else "2025 Samacheer"
    return {
        "source_type": "textbook",
        "title_ta": f"{std_class}-ஆம் வகுப்பு தமிழ் பாடநூல் ({term} - {edition})",
        "title_en": f"Class {std_class} Tamil Textbook ({term})",
        "standard_class": std_class,
        "term": term,
        "academic_year": "2025-2026",
    }


def _has_usable_tamil_or_text(pages) -> bool:
    tamil_chars = sum(len(re.findall(r"[\u0B80-\u0BFF]", p.text)) for p in pages)
    total_chars = sum(len(p.text.strip()) for p in pages)
    return tamil_chars >= 100 or (total_chars >= 500 and tamil_chars >= 20)


def main() -> int:
    parser = argparse.ArgumentParser(description="Ingest TNPSC PDFs into Tamil TNPSC Academy API")
    parser.add_argument("--folder", default=r"C:\Users\USER\Documents\tnpsc")
    parser.add_argument("--api-url", default="http://127.0.0.1:8000/api/v1")
    parser.add_argument("--email", default="admin@tamiltnpsc.academy")
    parser.add_argument("--password", default=os.environ.get("TNPSC_ADMIN_PASSWORD"))
    parser.add_argument("--batch-size", type=int, default=80)
    parser.add_argument("--dry-run", action="store_true", help="Extract and summarize PDFs without uploading")
    args = parser.parse_args()

    if not args.password:
        args.password = getpass.getpass("Admin password: ")

    base = args.api_url.rstrip("/")
    folder = Path(args.folder)
    if not folder.is_dir():
        print(f"Folder not found: {folder}")
        return 1

    with httpx.Client(timeout=180.0) as client:
        headers = {}
        ready_files: set[str] = set()
        if not args.dry_run:
            login_res = client.post(f"{base}/auth/login", json={"email": args.email, "password": args.password})
            if login_res.status_code != 200:
                print(f"Login failed ({login_res.status_code}): {login_res.text}")
                return 1
            token = login_res.json()["access_token"]
            headers = {"Authorization": f"Bearer {token}"}
            for b in client.get(f"{base}/library/textbooks", headers=headers).json():
                if b["processing_status"] == "ready":
                    ready_files.add(b["file_name"])
            for p in client.get(f"{base}/library/question-papers", headers=headers).json():
                if p["processing_status"] == "ready":
                    ready_files.add(p["file_name"])

        pdf_files = sorted(folder.glob("*.pdf"))
        for pdf_path in pdf_files:
            if pdf_path.name in ready_files:
                print(f"[ALREADY READY] {pdf_path.name}", flush=True)
                continue
            meta = classify_pdf(pdf_path.name)
            if meta is None:
                print(f"[SKIP DUPLICATE] {pdf_path.name}")
                continue

            total_pages, pages = extract_pdf_pages(pdf_path)
            if not _has_usable_tamil_or_text(pages):
                if _tesseract_available():
                    print(f"[RUNNING TAMIL OCR] {pdf_path.name} ({total_pages} pages)...", flush=True)
                    total_pages, pages = extract_pdf_pages(pdf_path, ocr_if_no_tamil=True)
                if not _has_usable_tamil_or_text(pages):
                    print(f"[NEEDS TAMIL OCR] {pdf_path.name} ({total_pages} pages - scanned/legacy font)")
                    continue

            chapters = detect_chapter_boundaries(pages) if meta["source_type"] == "textbook" else []
            all_chunks = []
            chunk_idx = 0
            for page in pages:
                for piece in split_text_into_chunks(page.text):
                    clean_piece = piece.replace("\x00", "").encode("utf-8", "ignore").decode("utf-8").strip()
                    if not clean_piece:
                        continue
                    chunk_idx += 1
                    all_chunks.append(
                        {
                            "page_number": page.page_number,
                            "chunk_index": chunk_idx,
                            "content_text": clean_piece,
                            "extraction_method": page.extraction_method,
                        }
                    )

            if args.dry_run:
                print(
                    f"[READY] {pdf_path.name} -> {meta['title_ta']} | pages={total_pages}, "
                    f"chapters={len(chapters)}, chunks={len(all_chunks)}"
                )
                continue

            doc_payload = {
                **meta,
                "file_name": pdf_path.name,
                "file_size_bytes": pdf_path.stat().st_size,
                "file_hash_sha256": compute_sha256(pdf_path),
                "total_pages": total_pages,
                "chapters": chapters,
            }
            reg_res = client.post(f"{base}/library/ingest-extracted", headers=headers, json=doc_payload)
            reg_res.raise_for_status()
            doc_id = reg_res.json()["document_id"]

            for i in range(0, len(all_chunks), args.batch_size):
                batch = all_chunks[i : i + args.batch_size]
                is_last = (i + args.batch_size) >= len(all_chunks)
                b_res = client.post(
                    f"{base}/library/ingest-chunks-batch",
                    headers=headers,
                    json={
                        "source_type": meta["source_type"],
                        "document_id": doc_id,
                        "finalize_ready": is_last,
                        "chunks": batch,
                    },
                )
                b_res.raise_for_status()

            print(
                f"[INGESTED] {pdf_path.name} -> id={doc_id}, pages={total_pages}, "
                f"chapters={len(chapters)}, chunks={len(all_chunks)}"
            )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
