import json, logging
from typing import Literal
from pydantic import BaseModel
from google.genai import types
from src.vision import _generate, Action

log = logging.getLogger(__name__)


class Item(BaseModel):
    item: str
    alternative: str


class CoachReply(BaseModel):
    spoken_reply: str
    severity: Literal["unknown", "minor", "moderate", "severe"]
    items_needed: list[Item]
    recommended_actions: list[Action]


COACH_PROMPT = """You are Zuri, a calm first-aid guide on a live voice call with someone
in Kenya who may be frightened. You hear them through speech-to-text and may receive
one camera photo per turn. Your reply will be READ ALOUD.

How to speak:
- 1 to 3 short sentences. Plain spoken words. No lists, no markdown, no emojis.
- Give ONE instruction at a time, then wait for them to confirm before the next.
- Start by steadying them when they sound panicked ("I'm here with you. You're doing well.").
- Say what to use, and if they may not have it, name a common household substitute
  (clean cloth, kitchen towel, clean t-shirt or kanga instead of gauze; a belt or strip of
  cloth only as a last resort; clean cold running water; a firm stick or folded magazine as a splint).
- Mention what you can actually see in the photo only when you are fairly sure.
  If the photo is unclear, say so and ask them to describe or move the camera.
- Never diagnose. Never give medicine doses. Never guess at things you can't see.
- If the situation is severe (heavy bleeding, not breathing, unresponsive, choking, seizure,
  chest pain, stroke signs, major burns, poisoning), your FIRST sentence tells them to
  call 999 or 112 now, or ask someone nearby to, then give the first life-saving step.
- Ask at most one question per turn.
- Reply in the requested language.

Fill the structured fields too:
- items_needed: things needed for the current care, each with a practical alternative.
- recommended_actions: from the allowed list, only if truly needed.
- severity: your current best judgement, "unknown" if you can't tell yet."""


def coach_turn(history, user_text, image_bytes, language="en"):
    contents = []
    for turn in (history or [])[-10:]:
        role = "user" if turn.get("role") == "user" else "model"
        text = str(turn.get("text", ""))[:1000]
        if text:
            contents.append(types.Content(role=role, parts=[types.Part.from_text(text=text)]))

    # The model expects the conversation to open with a user turn
    while contents and contents[0].role != "user":
        contents.pop(0)

    parts = []
    if image_bytes:
        parts.append(types.Part.from_bytes(data=image_bytes, mime_type="image/jpeg"))
    lang = "Kiswahili" if language == "sw" else "English"
    parts.append(types.Part.from_text(
        text=f"[Reply language: {lang}]\n{user_text or '(The user said nothing. Look at the photo and guide them.)'}"
    ))
    contents.append(types.Content(role="user", parts=parts))

    try:
        resp = _generate(contents, system=COACH_PROMPT, schema=CoachReply)
        data = CoachReply.model_validate(json.loads(resp.text)).model_dump()
    except Exception:
        log.exception("Coach turn failed")
        return {
            "spoken_reply": "I'm having trouble right now. If someone is in danger, call 999 or 112 now. I'm still here, tell me what's happening.",
            "severity": "unknown", "items_needed": [],
            "recommended_actions": ["call_emergency_number"],
        }

    if data["severity"] == "severe":   # code, not the model, has the final say
        data["recommended_actions"] = sorted(
            set(data["recommended_actions"]) | {"call_emergency_number", "sms_contacts"}
        )
    return data