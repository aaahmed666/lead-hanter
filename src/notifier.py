"""إرسال الملخص اليومي إلى محادثة المستخدم نفسه عبر Telegram Bot."""
import logging

from .config import Secrets
from .db import LeadStore
from .http import RequestFailed, request_json
from .models import Lead

log = logging.getLogger(__name__)

MAX_MESSAGE = 3900
MAX_LEAD_TEXT = 350
MAX_URL = 1000
SERVICE_LABELS = {"project": "مشروع", "survey": "تحليل واستبيان", "respondents": "محتاج ردود",
                  "thesis": "ماجستير أو دكتوراه", "idea": "فكرة مشروع"}


def format_lead(lead: Lead) -> str:
    text = lead.text if len(lead.text) <= MAX_LEAD_TEXT else lead.text[:MAX_LEAD_TEXT] + "…"
    label = SERVICE_LABELS.get(lead.service or "", "نادٍ طلابي" if lead.intent == "club" else "طلب")
    place = f" | {lead.university}" if lead.university else ""
    link = lead.url[:MAX_URL] or "افتح لوحة التحكم لتقرأه كاملًا."
    return f"[{lead.score}/10] {label} | {lead.platform}{place}\n{text}\n{link}"


def _length(text: str) -> int:
    # Telegram يحسب الطول بوحدات UTF-16، والإيموجي وحدتان
    return len(text.encode("utf-16-le")) // 2


def build_messages(leads: list[Lead], limit: int = MAX_MESSAGE) -> list[tuple[str, list[Lead]]]:
    """يقسم النتائج لرسائل دون قطع نتيجة، ويعيد مع كل رسالة نتائجها."""
    messages: list[tuple[str, list[Lead]]] = []
    for lead in leads:
        block = format_lead(lead)
        if messages and _length(messages[-1][0]) + _length(block) + 2 <= limit:
            text, included = messages[-1]
            messages[-1] = (f"{text}\n\n{block}", included + [lead])
        else:
            messages.append((block, [lead]))
    return messages


def send_digest(leads: list[Lead], secrets: Secrets, store: LeadStore) -> int:
    if not secrets.telegram_bot_token or not secrets.telegram_chat_id:
        log.warning("Telegram غير مُعد، لم يُرسل شيء (النتائج محفوظة وستُرسل لاحقًا)")
        return 0
    sent = 0
    url = f"https://api.telegram.org/bot{secrets.telegram_bot_token}/sendMessage"
    for text, included in build_messages(leads):
        try:
            request_json("POST", url, json={"chat_id": secrets.telegram_chat_id, "text": text,
                                            "link_preview_options": {"is_disabled": True}})
        except RequestFailed as exc:
            log.error("فشل الإرسال إلى Telegram: %s", exc)
            break
        store.mark_notified(included)
        sent += len(included)
    return sent
