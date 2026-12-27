"""المحادثة مع كل معلن في جروب الفريق: إعلانه ورابطه، وما كتبناه له، وما رد به.

تُعرض للفريق فقط. لا يصل شيء من هنا إلى المعلن.
"""
import json
import logging
import re
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from html import escape

from .config import ROOT, Secrets
from .db import LeadStore
from .http import RequestFailed
from .models import clean
from .notifier import call, send_text

log = logging.getLogger(__name__)
TEXTS_PATH = ROOT / "dashboard" / "src" / "lib" / "askTexts.json"
PROVIDER = "provider:"  # في جدول cards، ليُعرف المعلن من الطلب
TASKS = "ABCDEF"
US, THEM = "us", "them"
OWNER = "owner"
SAUDI = timezone(timedelta(hours=3))
MAX_AD = 350
MAX_MESSAGE = 600
MAX_TALK = 2800  # حد رسالة Telegram 4096
OUR_ANSWER_RE = re.compile(r"^\s*رديت(?:\s+عليه)?\s*[:：\n]\s*")
STATES = {"new": "", "closed": "✖️ مقفول.",
          "asked": "⏳ مستنيين رده. لما يرد، الصق كلامه كرد على الرسالة دي. "
                   "ولو كتبت له تاني، ابدأ بـ «رديت:» وبعدها اللي كتبته."}


@lru_cache(maxsize=None)
def _texts() -> dict:
    return json.loads(TEXTS_PATH.read_text(encoding="utf-8"))


def ask_message(task: str) -> str:
    """تطابق askMessage في dashboard/src/lib/pricing.ts."""
    return _texts()["ask"].replace("{task}", _texts()["tasks"][task])


def _when(iso: str) -> str:
    return datetime.fromisoformat(iso).astimezone(SAUDI).strftime("%d/%m %H:%M")


def _line(message: dict) -> str:
    by = message["by"] if message["by"] and message["by"] != OWNER else ""
    who = f"إحنا ({escape(by)})" if by else "إحنا" if message["side"] == US else "المعلن"
    return f"<b>{who}</b> {_when(message['at'])}\n<blockquote>{escape(message['text'][:MAX_MESSAGE])}</blockquote>"


def conversation(messages: list[dict]) -> str:
    """آخر ما يتسع له الحد. الباقي في صفحة «الأسعار»."""
    lines, size = [], 0
    for message in reversed(messages):
        line = _line(message)
        size += len(line)
        if lines and size > MAX_TALK:
            lines.append("… الأقدم في صفحة «الأسعار»")
            break
        lines.append(line)
    return "\n".join(reversed(lines))


def card(provider: dict, messages: list[dict], task: str = "") -> tuple[str, dict]:
    """نص HTML وأزراره. قبل الإرسال: رسالة جاهزة وزر «بعتله». بعده: المحادثة."""
    parts = [f"💰 معلن على {escape(provider['platform'])}\n<blockquote>{escape(provider['text'][:MAX_AD])}"
             f"</blockquote>\n{escape(provider['url'])}"]
    rows = [[{"text": "افتح الإعلان", "url": provider["url"]}]]
    if messages:
        parts.append(f"💬 المحادثة، بتوقيت السعودية\n{conversation(messages)}")
    if provider["status"] == "new" and task:
        parts.append(f"المس الرسالة لنسخها، وابعتها له من الإعلان:\n<code>{escape(ask_message(task))}</code>")
        rows.append([{"text": "✅ بعتله", "callback_data": f"ask{task}:{provider['id']}"},
                     {"text": "✖️ مش مناسب", "callback_data": f"unfit:{provider['id']}"}])
    elif provider["status"] == "quoted":
        parts.append(f"<b>💵 السعر: {provider['price']:g} ريال</b>")
    elif state := STATES[provider["status"]]:
        parts.append(f"<b>{state}</b>")
    return "\n\n".join(parts), {"inline_keyboard": rows}


def show(provider_id: str, secrets: Secrets, store: LeadStore, task: str = "", fresh: bool = False) -> bool:
    """يحدّث رسالة المعلن في الجروب. fresh، أو من ليس له رسالة: رسالة جديدة في آخر الجروب. يرمي RequestFailed."""
    provider = store.provider(provider_id)
    if not provider:
        return False
    text, buttons = card(provider, store.messages(provider_id), task)
    lead_id = f"{PROVIDER}{provider_id}"
    old = store.cards_of(lead_id)
    for chat_id, message_id in old:
        try:
            call("editMessageText", secrets, chat_id=chat_id, message_id=message_id, text=text, parse_mode="HTML",
                 reply_markup=buttons, link_preview_options={"is_disabled": True})
        except RequestFailed as exc:  # لم يتغير شيء، أو الرسالة قديمة
            log.info("telegram: لم تتغير الرسالة: %s", exc)
    if old and not fresh:
        return False
    sent = send_text(text, secrets, parse_mode="HTML", reply_markup=buttons)
    store.save_card(secrets.telegram_chat_id, sent["message_id"], lead_id)
    return True


def record(provider_id: str, text: str, by: str, store: LeadStore) -> str:
    """ما لصقه الفريق: رد المعلن، أو ما كتبناه له إذا بدأ بـ «رديت:». يعيد صاحب الكلام."""
    ours = OUR_ANSWER_RE.match(text)
    said = clean(text[ours.end():] if ours else text)[:MAX_MESSAGE]
    side = US if ours else THEM
    store.add_message(provider_id, side, said, by if ours else None)
    if side == THEM:
        store.note_provider(provider_id, said)
    return side
