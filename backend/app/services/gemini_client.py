from __future__ import annotations

from functools import lru_cache
from threading import Lock
import time
from typing import TYPE_CHECKING, Any, Optional

from app.core.config import get_settings

if TYPE_CHECKING:
    from google import genai
    from google.genai import types

_MODEL_LOCK = Lock()
_RESOLVED_MODEL: Optional[str] = None
_NO_THINKING_CONFIG_MODELS: set[str] = set()


@lru_cache(maxsize=4)
def get_genai_client(api_key: str) -> "genai.Client":
    """Reuse a cached Gemini client across requests to avoid repeated connection setup."""
    from google import genai

    return genai.Client(api_key=api_key)


def _candidate_models(preferred: str) -> list[str]:
    models: list[str] = []
    with _MODEL_LOCK:
        if _RESOLVED_MODEL:
            models.append(_RESOLVED_MODEL)
    for model in [preferred, "gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemini-2.5-flash"]:
        if model and model not in models:
            models.append(model)
    return models


def _with_fast_thinking(
    candidate: str,
    config: Optional["types.GenerateContentConfig"],
) -> Optional["types.GenerateContentConfig"]:
    with _MODEL_LOCK:
        skip_thinking = candidate in _NO_THINKING_CONFIG_MODELS or "lite" in candidate.lower()
    if skip_thinking:
        return config
    from google.genai import types

    if config is None:
        return types.GenerateContentConfig(
            thinking_config=types.ThinkingConfig(thinking_budget=0),
        )
    if config.thinking_config is None:
        return config.model_copy(
            update={"thinking_config": types.ThinkingConfig(thinking_budget=0)},
        )
    return config


def generate_content_fast(
    contents: Any,
    config: Optional[types.GenerateContentConfig] = None,
) -> tuple[str, Any]:
    """Call Gemini with cached client, zero thinking overhead, and sticky model fallback."""
    settings = get_settings()
    api_key = (settings.GEMINI_API_KEY or "").strip()
    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY கட்டமைக்கப்படவில்லை. Render Environment Variables (அல்லது backend/.env கோப்பில்) GEMINI_API_KEY சேர்த்து மீண்டும் முயற்சிக்கவும்."
        )

    client = get_genai_client(api_key)
    last_exc: Exception | None = None

    for candidate in _candidate_models(settings.GEMINI_MODEL):
        fast_config = _with_fast_thinking(candidate, config)
        try:
            response = client.models.generate_content(
                model=candidate,
                contents=contents,
                config=fast_config,
            )
            with _MODEL_LOCK:
                global _RESOLVED_MODEL
                _RESOLVED_MODEL = candidate
            return candidate, response
        except Exception as exc:
            err_msg = str(exc)
            if fast_config is not config and ("400" in err_msg or "INVALID_ARGUMENT" in err_msg or "thinking" in err_msg.lower()):
                with _MODEL_LOCK:
                    _NO_THINKING_CONFIG_MODELS.add(candidate)
                try:
                    response = client.models.generate_content(
                        model=candidate,
                        contents=contents,
                        config=config,
                    )
                    with _MODEL_LOCK:
                        _RESOLVED_MODEL = candidate
                    return candidate, response
                except Exception as inner_exc:
                    exc = inner_exc
                    err_msg = str(inner_exc)

            last_exc = exc
            if "NOT_FOUND" in err_msg or "404" in err_msg:
                continue
            if "503" in err_msg or "UNAVAILABLE" in err_msg or "429" in err_msg or "RESOURCE_EXHAUSTED" in err_msg:
                time.sleep(1.5)
                try:
                    response = client.models.generate_content(
                        model=candidate,
                        contents=contents,
                        config=fast_config,
                    )
                    with _MODEL_LOCK:
                        _RESOLVED_MODEL = candidate
                    return candidate, response
                except Exception as retry_exc:
                    last_exc = retry_exc
                    continue
            raise

    raise RuntimeError(f"Gemini model call failed: {last_exc}")
