"""Optional LLM, Indian-language translation, and TTS service (Sarvam AI + Anthropic)."""
import logging
from typing import Optional

import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)

SARVAM_LANG_MAP = {
    "en": "en-IN",
    "kn": "kn-IN",
    "hi": "hi-IN",
    "ml": "ml-IN",
    "ta": "ta-IN",
    "te": "te-IN",
    "mr": "mr-IN",
    "bn": "bn-IN",
    "gu": "gu-IN",
    "pa": "pa-IN",
    "or": "od-IN",
}


def call_llm(prompt: str, max_tokens: int = 500) -> Optional[str]:
    """Call Sarvam AI (sarvam-105b) or Anthropic Claude if configured.

    Returns generated text or None on failure or if unconfigured.
    """
    settings = get_settings()

    if settings.SARVAM_API_KEY:
        try:
            resp = httpx.post(
                "https://api.sarvam.ai/v1/chat/completions",
                headers={
                    "api-subscription-key": settings.SARVAM_API_KEY,
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.LLM_MODEL or "sarvam-105b",
                    "messages": [
                        {
                            "role": "system",
                            "content": "You are ClimateGuard AI Mission Control. Be concise, factual, and preserve all numeric values exactly.",
                        },
                        {"role": "user", "content": prompt},
                    ],
                    "max_tokens": max(350, max_tokens),
                },
                timeout=httpx.Timeout(connect=2.0, read=6.0, write=4.0, pool=2.0),
            )
            if resp.status_code == 200:
                data = resp.json()
                msg = (data.get("choices") or [{}])[0].get("message", {})
                content = msg.get("content")
                if isinstance(content, str) and content.strip():
                    return content.strip()
        except Exception as e:
            logger.warning(f"Sarvam LLM call failed: {e}. Checking fallback.")

    if not settings.ANTHROPIC_API_KEY:
        return None

    try:
        import anthropic

        client = anthropic.Anthropic(api_key=settings.ANTHROPIC_API_KEY)
        model = settings.LLM_MODEL or "claude-3-haiku-20240307"
        response = client.messages.create(
            model=model,
            max_tokens=max_tokens,
            messages=[{"role": "user", "content": prompt}],
        )
        if response.content and len(response.content) > 0:
            return response.content[0].text
        return None
    except Exception as e:
        logger.warning(f"Anthropic LLM call failed: {e}. Falling back to template.")
        return None


def translate_with_sarvam(text: str, target_lang: str, source_lang: str = "en") -> Optional[str]:
    """Translate alert text into Indian languages via Sarvam AI Mayura."""
    settings = get_settings()
    if not settings.SARVAM_API_KEY:
        return None

    target_code = SARVAM_LANG_MAP.get(target_lang)
    source_code = SARVAM_LANG_MAP.get(source_lang, "en-IN")
    if not target_code or target_code == source_code:
        return None

    try:
        resp = httpx.post(
            "https://api.sarvam.ai/translate",
            headers={
                "api-subscription-key": settings.SARVAM_API_KEY,
                "Content-Type": "application/json",
            },
            json={
                "input": text[:1000],
                "source_language_code": source_code,
                "target_language_code": target_code,
                "model": "mayura:v1",
            },
            timeout=httpx.Timeout(connect=2.0, read=6.0, write=4.0, pool=2.0),
        )
        if resp.status_code == 200:
            translated = resp.json().get("translated_text")
            if isinstance(translated, str) and translated.strip():
                return translated.strip()
    except Exception as e:
        logger.warning(f"Sarvam translate failed ({target_lang}): {e}")
    return None


def tts_with_sarvam(text: str, lang: str = "en") -> Optional[str]:
    """Generate base64 WAV audio via Sarvam AI Bulbul v3 TTS."""
    settings = get_settings()
    if not settings.SARVAM_API_KEY:
        return None

    target_code = SARVAM_LANG_MAP.get(lang, "en-IN")
    try:
        resp = httpx.post(
            "https://api.sarvam.ai/text-to-speech",
            headers={
                "api-subscription-key": settings.SARVAM_API_KEY,
                "Content-Type": "application/json",
            },
            json={
                "text": text[:500],
                "target_language_code": target_code,
                "model": "bulbul:v3",
                "speaker": "shubh",
            },
            timeout=httpx.Timeout(connect=2.0, read=8.0, write=4.0, pool=2.0),
        )
        if resp.status_code == 200:
            audios = resp.json().get("audios") or []
            if audios and isinstance(audios[0], str):
                return audios[0]
    except Exception as e:
        logger.warning(f"Sarvam TTS failed ({lang}): {e}")
    return None
