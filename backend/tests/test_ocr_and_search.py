from PIL import Image

from app.services.pdf_processor import _clean_ocr_image, _sanitize_text


def test_clean_ocr_image_returns_grayscale():
    rgb = Image.new("RGB", (64, 64), color=(240, 240, 240))
    cleaned = _clean_ocr_image(rgb)
    assert cleaned.mode == "L"
    assert cleaned.size == (64, 64)


def test_sanitize_text_strips_nul_and_zero_width_chars():
    raw = "தமிழ்\x00\u200b\u200c மொழி"
    assert _sanitize_text(raw) == "தமிழ் மொழி"
