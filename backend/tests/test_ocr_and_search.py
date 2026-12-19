from PIL import Image

from app.services.pdf_processor import _clean_ocr_image, _sanitize_text, reflow_tamil_text


def test_clean_ocr_image_returns_grayscale():
    rgb = Image.new("RGB", (64, 64), color=(240, 240, 240))
    cleaned = _clean_ocr_image(rgb)
    assert cleaned.mode == "L"
    assert cleaned.size == (64, 64)


def test_sanitize_text_strips_nul_and_zero_width_chars():
    raw = "தமிழ்\x00\u200b\u200c மொழி"
    assert _sanitize_text(raw) == "தமிழ் மொழி"


def test_reflow_tamil_text_removes_watermarks_and_joins_split_words():
    raw = (
        "athiyamanteam.com | TNPSC Exam - Video Class+ Test Batch-| 8681859181\n"
        "குழந்\nதைகளின் \nஉலகம் \nவண்ண\nமயமானது!\n"
        "உற்\ufffdாக உள்ளம்."
    )
    cleaned = reflow_tamil_text(raw)
    assert "athiyamanteam.com" not in cleaned
    assert "\ufffd" not in cleaned
    assert "குழந்தைகளின்" in cleaned
    assert "உற்ாக உள்ளம்." in cleaned
