"""شكل الطلب في تيليجرام: لكل منصة رمزها ولونها، ثم نص الطلب، ورد مقترح يُنسخ بلمسة، وأزرار القرار."""
import json
import logging
import re
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from html import escape
from urllib.parse import urlencode

from .config import ROOT
from .models import Lead

log = logging.getLogger(__name__)
DRAFTS_PATH = ROOT / "dashboard" / "src" / "lib" / "replyDrafts.json"
MAX_LEAD_TEXT = 700
MAX_REPLY = 1000
X_POST_RE = re.compile(r"https://(?:www\.)?(?:x|twitter)\.com/\w+/status/(\d+)")
MESSAGE_URL_RE = re.compile(r"https://t\.me/(?:c/(\d+)|(\w{4,}))/(\d+)/?")  # رسالة في جروب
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
EDIT_HINT = "<i>لتغييره، رد على الكارت: «رد: النص» أو «عرض: 200 ريال خلال 3 أيام»</i>"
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


def can_send(platform: str, url: str) -> bool:
    """كاتب رسالة الجروب في تيليجرام وحده يصله الإرسال من هنا. باقي المنصات بلا طريق رسمي."""
    return platform == "telegram" and MESSAGE_URL_RE.fullmatch(url) is not None


def offer(lead: Lead, terms: str) -> str:
    """terms ما كتبه الفريق: السعر والمدة. لا يُخترع سعر."""
    texts = _drafts()["offer"]
    return texts["text"].replace("{topic}", texts["topics"][_topic(lead)]).replace("{terms}", terms.rstrip(" .،"))


def followup_texts() -> dict:
    return _drafts()["followup"]


def inbound_reply() -> str:
    return _drafts().get("inbound", "")


def shown_reply(message: dict) -> str:
    """النص المقترح كما يراه من ضغط الزر، فلا يُرسل غيره. مواضع Telegram بوحدات UTF-16."""
    raw = (message.get("text") or "").encode("utf-16-le")
    for entity in message.get("entities") or []:
        if entity["type"] == "code":
            return raw[entity["offset"] * 2:(entity["offset"] + entity["length"]) * 2].decode("utf-16-le")
    return ""


def draft(lead: Lead) -> str:
    drafts, topic = _drafts(), _topic(lead)
    if not drafts:
        return ""
    tip = drafts["tips"].get(lead.specialty or "")
    if can_send(lead.platform, lead.url):
        return drafts["first"]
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


def card_text(lead: Lead, state: str = "", reply: str = "") -> str:
    """HTML. بعد القرار يختفي الرد المقترح وتظهر الحالة."""
    icon, name = LOOKS.get(lead.platform, OTHER_LOOK)
    facts = [_label(lead), lead.university, f"القوة {lead.score}/10",
             f"نُشر {saudi_time(lead.published_at)}" if lead.published_at else None]
    card = (f"{icon * 3} <b>طالب على {name}</b> {icon * 3}\n{escape(' | '.join(filter(None, facts)))}\n"
            f"<blockquote>{escape(_body(lead))}</blockquote>")
    if state:
        return f"{card}\n<b>{escape(state)}</b>"
    reply = reply or draft(lead)
    title = "رد مقترح، والزر يبعته من حساب الشركة" if can_send(lead.platform, lead.url) else "رد مقترح، المسه لنسخه"
    return f"{card}\n{title}:\n<code>{escape(reply)}</code>\n{EDIT_HINT}" if reply else card


def _send_button(lead: Lead, reply: str) -> dict | None:
    if can_send(lead.platform, lead.url):
        return {"text": "📨 ابعت الرد", "callback_data": f"send:{lead.id}"}
    if lead.platform == "x" and (post := X_POST_RE.match(lead.url)):
        query = urlencode({"in_reply_to": post[1], "text": reply})
        return {"text": "📨 افتح الرد جاهز", "url": f"https://x.com/intent/post?{query}"}
    return None


def keyboard(lead: Lead, decided: bool = False, reply: str = "") -> dict:
    rows = []
    if lead.url.startswith(("https://", "http://")):
        rows.append([{"text": "افتح المنشور", "url": lead.url}])
    actions = {"undo": "↩️ رجّعه"} if decided else ACTIONS
    if len(f"replied:{lead.id}".encode()) <= MAX_CALLBACK:
        reply = reply or draft(lead)
        if not decided and reply:
            rows.append(list(filter(None, (_send_button(lead, reply),
                                           {"text": "💵 عرض سعر", "callback_data": f"offer:{lead.id}"}))))
        rows.append([{"text": label, "callback_data": f"{action}:{lead.id}"} for action, label in actions.items()])
    return {"inline_keyboard": rows}
