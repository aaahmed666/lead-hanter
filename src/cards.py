"""شكل الطلب في تيليجرام: لكل منصة رمزها ولونها، ثم نص الطلب، ورد مقترح يُنسخ بلمسة، وأزرار القرار."""
import json
import logging
from datetime import datetime, timedelta, timezone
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
# رمز واحد لكل منصة، فيُعرف مصدر الطلب من أول نظرة. معلنو الأسعار لهم 💰 في provider_talk.py
LOOKS = {"x": ("⬛", "إكس"), "facebook": ("🟦", "فيسبوك"), "instagram": ("🟪", "إنستجرام"),
         "telegram": ("✈️", "تيليجرام"), "youtube": ("🟥", "يوتيوب"), "tiktok": ("🎵", "تيك توك"),
         "linkedin": ("💼", "لينكدإن"), "snapchat": ("👻", "سناب شات"), "threads": ("🧵", "ثريدز"),
         "reddit": ("🟧", "ريديت"), "discord": ("🎮", "ديسكورد"), "whatsapp": ("🟩", "واتساب"),
         "website": ("🌐", "الموقع")}
OTHER_LOOK = ("🔎", "مصدر آخر")
SAUDI = timezone(timedelta(hours=3))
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


def platform_name(platform: str) -> str:
    return LOOKS.get(platform, OTHER_LOOK)[1]


def saudi_time(iso: str) -> str:
    return datetime.fromisoformat(iso).astimezone(SAUDI).strftime("%d/%m %H:%M")


def _label(lead: Lead) -> str:
    return SERVICE_LABELS.get(lead.service or "", "نادٍ طلابي" if lead.intent == "club" else "طلب")


def _body(lead: Lead) -> str:
    return lead.text if len(lead.text) <= MAX_LEAD_TEXT else lead.text[:MAX_LEAD_TEXT] + "…"


def format_lead(lead: Lead) -> str:
    """نص بلا تنسيق، لمعاينة سطر الأوامر."""
    place = f" | {lead.university}" if lead.university else ""
    return f"[{lead.score}/10] {_label(lead)} | {lead.platform}{place}\n{_body(lead)}"


def card_text(lead: Lead, state: str = "") -> str:
    """HTML. بعد القرار يختفي الرد المقترح وتظهر الحالة."""
    icon, name = LOOKS.get(lead.platform, OTHER_LOOK)
    facts = [_label(lead), lead.university, f"القوة {lead.score}/10",
             f"نُشر {saudi_time(lead.published_at)}" if lead.published_at else None]
    card = (f"{icon * 3} <b>طالب على {name}</b> {icon * 3}\n{escape(' | '.join(filter(None, facts)))}\n"
            f"<blockquote>{escape(_body(lead))}</blockquote>")
    if state:
        return f"{card}\n<b>{escape(state)}</b>"
    reply = draft(lead)
    return f"{card}\nرد مقترح، المسه لنسخه:\n<code>{escape(reply)}</code>" if reply else card


def keyboard(lead: Lead, decided: bool = False) -> dict:
    rows = []
    if lead.url.startswith(("https://", "http://")):
        rows.append([{"text": "افتح المنشور", "url": lead.url}])
    actions = {"undo": "↩️ رجّعه"} if decided else ACTIONS
    if len(f"replied:{lead.id}".encode()) <= MAX_CALLBACK:
        rows.append([{"text": label, "callback_data": f"{action}:{lead.id}"} for action, label in actions.items()])
    return {"inline_keyboard": rows}
