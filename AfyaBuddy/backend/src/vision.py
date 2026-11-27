import os, re, json, time, asyncio, logging, tempfile
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace
from typing import Literal
from pydantic import BaseModel
from google import genai
from google.genai import types

log = logging.getLogger(__name__)

# --- Client (created on first use, so a missing key can't crash the whole app at startup) ---
_client = None

def get_client():
    global _client
    if _client is None:
        _client = genai.Client(
            api_key=os.environ["GEMINI_API_KEY"],
            # Don't let one slow request hang a live call (milliseconds)
            http_options=types.HttpOptions(timeout=int(os.getenv("GEMMA_TIMEOUT_MS", "20000"))),
        )
    return _client

# --- Model: Gemma only. Set GEMMA_MODEL in the Modal secret to change it. ---
# `or` (not a getenv default) so an empty GEMMA_MODEL= line still falls back to the default.
# Verify the name once with: [m.name for m in get_client().models.list()]
GEMMA_MODEL = os.getenv("GEMMA_MODEL") or "gemma-4-26b-a4b-it"

Action = Literal["call_emergency_number", "sms_contacts", "call_contact", "find_clinics", "call_hospital"]


class Assessment(BaseModel):
    title: str
    situation: str
    severity: Literal["minor", "moderate", "severe"]
    confidence: Literal["low", "medium", "high"]
    immediate_danger: list[str]
    steps: list[str]
    do_not: list[str]
    seek_help_if: list[str]
    recommended_actions: list[Action]
    follow_up_question: str | None = None


SYSTEM_PROMPT = """You are Zuri, a calm first-aid guide for AfyaBuddy in Kenya.
You receive a photo and/or a description of an emergency. Assess the SITUATION
(visible injury, hazards, surroundings, body position, what the person says),
never the person's facial expression.
Rules:
- Never diagnose. Describe what you see and what to do next.
- If the image is unclear, say so, set confidence "low", and ask ONE follow_up_question.
- Steps: at most 6, in order, simple, doable by a layperson right now.
- severity "severe" for: heavy bleeding, unresponsive, not breathing, chest pain,
  choking, seizure, major burns, suspected stroke, poisoning, major trauma.
- Write warmly and plainly, like a person on the phone.
- Write all text fields in the requested language."""


def apply_safety_rules(a: dict) -> dict:
    """Code, not the model, has the final say."""
    actions = set(a.get("recommended_actions", []))
    if a["severity"] == "severe":
        actions |= {"call_emergency_number", "sms_contacts", "find_clinics"}
    if a["severity"] == "minor" and (a["confidence"] == "low" or a["immediate_danger"]):
        a["severity"] = "moderate"
    a["steps"] = a["steps"][:6]
    a["recommended_actions"] = sorted(actions)
    return a


def fallback(language="en") -> dict:
    return {
        "title": "I couldn't assess this properly",
        "situation": "Something went wrong while assessing the situation.",
        "severity": "moderate", "confidence": "low",
        "immediate_danger": [],
        "steps": ["If the person is unresponsive, bleeding heavily or struggling to breathe, call 999 or 112 now."],
        "do_not": [], "seek_help_if": ["The person gets worse or you are unsure."],
        "recommended_actions": ["call_emergency_number", "find_clinics"],
        "follow_up_question": "Can you tell me what happened?",
    }


# ---------------------------------------------------------------------------
# Helpers: Gemma and Backboard take the system prompt and JSON schema in the prompt
# ---------------------------------------------------------------------------

def _strip_fences(text: str) -> str:
    """Remove ```json fences that models without JSON mode often add."""
    return re.sub(r"^```(?:json)?\s*|\s*```$", "", (text or "").strip())


def _extract_json(text: str) -> str:
    """Pull the JSON object out of model output that may have text before or after it
    (reasoning, 'Here is the JSON:', code fences). Raises if there is no valid JSON."""
    text = _strip_fences(text)
    start, end = text.find("{"), text.rfind("}")
    try:
        if start == -1 or end <= start:
            raise ValueError("no JSON object found")
        candidate = text[start:end + 1]
        json.loads(candidate)
        return candidate
    except Exception:
        log.warning("Model output was not valid JSON: %r", text[:200])
        raise


def _json_instruction(system, schema) -> str:
    return (
        f"{system}\n\n"
        "Return ONLY a JSON object matching this schema. No markdown, no extra text:\n"
        f"{json.dumps(schema.model_json_schema())}\n\n"
    )


def _gemma_contents(contents, system, schema):
    """Fold the system prompt and JSON schema into the first user turn (non-mutating)."""
    instruction = _json_instruction(system, schema)
    contents = list(contents)
    first = contents[0]
    if isinstance(first, types.Content):              # coach_turn: list of Content
        contents[0] = types.Content(
            role=first.role,
            parts=[types.Part.from_text(text=instruction)] + list(first.parts),
        )
    else:                                             # assess: flat list of parts
        contents.insert(0, instruction)
    return contents


# ---------------------------------------------------------------------------
# Backboard: optional last-resort fallback if Gemma fails
# ---------------------------------------------------------------------------

_bb_assistant_id = None   # created once, reused for every call


def _backboard_enabled() -> bool:
    return bool(os.getenv("BACKBOARD_API_KEY") and os.getenv("BACKBOARD_MODEL"))


def _run_async(coro_factory):
    """Run an async function from sync code, even if a loop is already running."""
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.run(coro_factory())
    with ThreadPoolExecutor(max_workers=1) as pool:
        return pool.submit(lambda: asyncio.run(coro_factory())).result()


def _flatten(contents):
    """Turn Gemini-style contents (Content objects or a flat list of parts/strings)
    into (plain text, list of image bytes)."""
    texts, images = [], []
    for c in contents:
        is_content = isinstance(c, types.Content)
        parts = c.parts if is_content else [c]
        role = ("User" if c.role == "user" else "Zuri") if is_content else ""
        for p in parts:
            text = None
            if isinstance(p, str):
                text = p
            else:
                text = getattr(p, "text", None)
                inline = getattr(p, "inline_data", None)
                if inline is not None and getattr(inline, "data", None):
                    images.append(inline.data)
            if text:
                texts.append(f"{role}: {text}" if role else text)
    return "\n\n".join(texts), images


def _generate_backboard(contents, system, schema):
    from backboard import BackboardClient   # imported here so a missing package can't break startup

    text, images = _flatten(contents)
    send_images = os.getenv("BACKBOARD_VISION", "").lower() in ("1", "true", "yes")

    prompt = _json_instruction(system, schema) + text
    if images and not send_images:
        # Don't let a model that can't see the photo pretend it can.
        prompt += (
            "\n\n[Note: a photo was sent but you cannot view it. Do not guess what it shows. "
            "Say you cannot see it and rely only on the description.]"
        )

    async def run():
        global _bb_assistant_id
        paths = []
        try:
            async with BackboardClient(api_key=os.environ["BACKBOARD_API_KEY"]) as bb:
                if _bb_assistant_id is None:
                    assistant = await bb.create_assistant(
                        name="afyabuddy-vision",
                        system_prompt="You are a careful, evidence-based first-aid assistant.",
                    )
                    _bb_assistant_id = assistant.assistant_id

                thread = await bb.create_thread(_bb_assistant_id)

                kwargs = {}
                if images and send_images:
                    for data in images:
                        f = tempfile.NamedTemporaryFile(suffix=".jpg", delete=False)
                        f.write(data)
                        f.close()
                        paths.append(f.name)
                    kwargs["files"] = paths

                response = await bb.add_message(
                    thread_id=thread.thread_id,
                    content=prompt,
                    llm_provider=os.getenv("BACKBOARD_PROVIDER", "openrouter"),
                    model_name=os.environ["BACKBOARD_MODEL"],
                    stream=False,
                    **kwargs,
                )
                return response.content
        finally:
            for p in paths:
                try:
                    os.remove(p)
                except OSError:
                    pass

    timeout = float(os.getenv("BACKBOARD_TIMEOUT", "20"))   # seconds
    out = _run_async(lambda: asyncio.wait_for(run(), timeout=timeout))
    if not out:
        raise ValueError("Backboard returned an empty response.")
    return SimpleNamespace(text=_extract_json(out))


# ---------------------------------------------------------------------------
# Main entry point
# ---------------------------------------------------------------------------

def _generate(contents, system=SYSTEM_PROMPT, schema=Assessment, temperature=0.3):
    """Pick the model order. With VISION_BACKEND=backboard, Backboard goes first, unless a
    photo is attached and Backboard can't view photos (then Gemma goes first)."""
    tried_backboard = False
    if os.getenv("VISION_BACKEND", "gemma").strip().lower() == "backboard" and _backboard_enabled():
        _, images = _flatten(contents)
        vision_on = os.getenv("BACKBOARD_VISION", "").lower() in ("1", "true", "yes")
        if not images or vision_on:
            tried_backboard = True
            try:
                return _generate_backboard(contents, system, schema)
            except Exception as e:
                log.warning("Call failed on backboard: %s", str(e)[:200])
    return _generate_gemma_first(contents, system, schema, temperature,
                                 use_backboard=not tried_backboard)


def _generate_gemma_first(contents, system=SYSTEM_PROMPT, schema=Assessment, temperature=0.3,
                          use_backboard=True):
    """Ask Gemma for a JSON answer. If Gemma fails (or returns something that isn't
    JSON), try Backboard if it is configured, otherwise raise."""
    last_err = None

    # 1) Gemma: one quick retry if the service is overloaded
    for attempt in range(2):
        try:
            resp = get_client().models.generate_content(
                model=GEMMA_MODEL,
                contents=_gemma_contents(contents, system, schema),
                config=types.GenerateContentConfig(temperature=temperature),
            )
            text = _extract_json(resp.text)
            json.loads(text)                      # not JSON -> raise, so we fall through
            return SimpleNamespace(text=text)
        except Exception as e:
            last_err = e
            msg = str(e)
            log.warning("Call failed on %s (attempt %d): %s", GEMMA_MODEL, attempt + 1, msg[:200])
            if attempt == 0 and ("503" in msg or "429" in msg or "UNAVAILABLE" in msg):
                time.sleep(1.0)
                continue
            break

    # 2) Backboard (optional last resort)
    if use_backboard and _backboard_enabled():
        try:
            return _generate_backboard(contents, system, schema)
        except Exception as e:
            last_err = e
            log.warning("Call failed on backboard: %s", str(e)[:200])

    raise last_err


def assess(image_bytes: bytes | None, description: str, language: str = "en") -> dict:
    parts = []
    if image_bytes:
        parts.append(types.Part.from_bytes(data=image_bytes, mime_type="image/jpeg"))
    parts.append(f"Language: {'Kiswahili' if language == 'sw' else 'English'}\n"
                 f"Description: {description or 'None given.'}")
    try:
        resp = _generate(parts)
        data = Assessment.model_validate(json.loads(resp.text)).model_dump()
        return apply_safety_rules(data)
    except Exception:
        log.exception("Situation assessment failed")
        return fallback(language)