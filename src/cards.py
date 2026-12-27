"""شكل الطلب في تيليجرام: نصه، ورد مقترح يُنسخ بلمسة، وأزرار قرار المستخدم."""
import json
import logging
from functools import lru_cache
from html import escape

from .config import ROOT
from .models import Lead

log = logging.getLogger(__name__)
DRAFTS_PATH = ROOT / "dashboard" / "src" / "lib" / "replyDrafts.json"
MAX_LEAD_TEXT = 700
MAX_CALLBACK = 64  # حد Telegram بالبايت
SERVICE_LABELS = {"project": "مشروع", "survey": "تحليل واستبيان", "respondents": "محتاج ردود",
                  "thesis": "ماجستير أو دكتوراه", "idea": "فكرة مشروع"}
ACTIONS = {"replied": "✅ رديت عليه", "skip": "⏭ مايستاهلش", "wrong": "⚠️ فيه غلط"}


@lru_cache(maxsize=None)
def _drafts() -> dict:
    try:
        return json.loads(DRAFTS_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        log.warning("تعذرت قراءة الردود المقترحة: %s", type(exc).__name__)
        return {}


def _topic(lead: Lead) -> str:
    """تطابق topicOf في dashboard/src/lib/replies.ts."""
    by_service = {"thesis": "thesis", "respondents": "respondents", "survey": "data", "idea": "idea"}
    return by_service.get(lead.service or "") or (lead.intent if lead.intent in ("idea", "writing") else "general")


def draft(lead: Lead) -> str:
    drafts, topic = _drafts(), _topic(lead)
    if not drafts:
        return ""
    tip = drafts["tips"].get(lead.specialty or "")
    if tip and topic not in ("data", "respondents"):
        return drafts["openers"]["comment"].replace("{tip}", tip)
    return drafts["drafts"][topic]["comment"][0]


def format_lead(lead: Lead) -> str:
    text = lead.text if len(lead.text) <= MAX_LEAD_TEXT else lead.text[:MAX_LEAD_TEXT] + "…"
    label = SERVICE_LABELS.get(lead.service or "", "نادٍ طلابي" if lead.intent == "club" else "طلب")
    place = f" | {lead.university}" if lead.university else ""
    return f"[{lead.score}/10] {label} | {lead.platform}{place}\n{text}"


def card_text(lead: Lead, state: str = "") -> str:
    """HTML. بعد القرار يختفي الرد المقترح وتظهر الحالة."""
    if state:
        return f"{escape(format_lead(lead))}\n\n<b>{escape(state)}</b>"
    reply = draft(lead)
    suggested = f"\n\nرد مقترح، المسه لنسخه:\n<code>{escape(reply)}</code>" if reply else ""
    return f"{escape(format_lead(lead))}{suggested}"


def keyboard(lead: Lead, decided: bool = False) -> dict:
    rows = []
    if lead.url.startswith(("https://", "http://")):
        rows.append([{"text": "افتح المنشور", "url": lead.url}])
    actions = {"undo": "↩️ رجّعه"} if decided else ACTIONS
    if len(f"replied:{lead.id}".encode()) <= MAX_CALLBACK:
        rows.append([{"text": label, "callback_data": f"{action}:{lead.id}"} for action, label in actions.items()])
    return {"inline_keyboard": rows}
