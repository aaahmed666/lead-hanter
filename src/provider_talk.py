"""المحادثة مع كل معلن في جروب الفريق: إعلانه ورابطه، وما كتبناه له، وما رد به.

تُعرض للفريق فقط. معلن تيليجرام تصله الرسالة من outbox.py بعد ضغطة على الزر.
"""
import json
import logging
import re
from functools import lru_cache
from html import escape

from .cards import can_send, platform_name, saudi_time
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
MAX_AD = 350
MAX_MESSAGE = 600
MAX_TALK = 2800  # حد رسالة Telegram 4096
OUR_ANSWER_RE = re.compile(r"^\s*رديت(?:\s+عليه)?\s*[:：\n]\s*")
STOP, RESUME = "stop", "resume"
STOPPED = "⏹ المحادثة متوقفة، ومش هنكتب له تاني."
STATES = {"new": "", "closed": "✖️ مش مناسب.",
          "asked": "⏳ مستنيين رده. لما يرد، الصق كلامه كرد على الرسالة دي. "
                   "ولو كتبت له تاني، ابدأ بـ «رديت:» وبعدها اللي كتبته."}
ANSWERED = "📩 رد علينا، والدور علينا. لما ترد عليه، اكتب هنا «رديت:» وبعدها اللي كتبته."


@lru_cache(maxsize=None)
def _texts() -> dict:
    return json.loads(TEXTS_PATH.read_text(encoding="utf-8"))


def ask_message(task: str) -> str:
    """تطابق askMessage في dashboard/src/lib/pricing.ts."""
    return _texts()["ask"].replace("{task}", _texts()["tasks"][task])


def suggestion(provider: dict, messages: list[dict]) -> str:
    """بعد رده فقط: سؤال عن السعر الناقص، أو شكر."""
    if not messages or messages[-1]["side"] != THEM or provider["status"] not in ("asked", "quoted"):
        return ""
    return _texts()["thanks" if provider["status"] == "quoted" else "followup"]


def _line(message: dict) -> str:
    by = message["by"] if message["by"] and message["by"] != OWNER else ""
    who = f"إحنا ({escape(by)})" if by else "إحنا" if message["side"] == US else "المعلن"
    return f"<b>{who}</b> {saudi_time(message['at'])}\n<blockquote>{escape(message['text'][:MAX_MESSAGE])}</blockquote>"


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


def card(provider: dict, messages: list[dict], task: str = "", reply: str = "") -> tuple[str, dict]:
    """نص HTML وأزراره. قبل الإرسال: رسالة جاهزة وزر «بعتله». بعده: المحادثة."""
    parts = [f"💰💰💰 <b>معلن على {platform_name(provider['platform'])}</b> 💰💰💰\n<blockquote>{escape(provider['text'][:MAX_AD])}"
             f"</blockquote>\n{escape(provider['url'])}"]
    rows = [[{"text": "افتح الإعلان", "url": provider["url"]}]]
    sendable = can_send(provider["platform"], provider["url"])
    if messages:
        parts.append(f"💬 المحادثة، بتوقيت السعودية\n{conversation(messages)}")
    if provider["status"] == "new" and task:
        parts.append(f"المس الرسالة لنسخها، وابعتها له من <b>حسابك الشخصي</b>، مش حساب الشركة:\n<code>{escape(reply or ask_message(task))}</code>")
        if sendable:
            rows.append([{"text": "📨 ابعت من حساب أحمد الشخصي", "callback_data": f"tell{task}:{provider['id']}"}])
        rows.append([{"text": "✅ بعتله", "callback_data": f"ask{task}:{provider['id']}"},
                     {"text": "✖️ مش مناسب", "callback_data": f"unfit:{provider['id']}"}])
    elif provider["status"] == "closed" and provider["asked_at"]:
        parts.append(f"<b>{STOPPED}</b>")
        rows.append([{"text": "▶️ كمّل المحادثة", "callback_data": f"{RESUME}:{provider['id']}"}])
    elif provider["status"] == "quoted":
        parts.append(f"<b>💵 السعر: {provider['price']:g} ريال</b>")
    elif provider["status"] == "asked" and messages and messages[-1]["side"] == THEM:
        parts.append(f"<b>{ANSWERED}</b>")
    elif state := STATES[provider["status"]]:
        parts.append(f"<b>{state}</b>")
    if provider["status"] in ("asked", "quoted"):
        if reply := reply or suggestion(provider, messages):
            parts.append(f"رد مقترح، ولتغييره رد على الكارت بـ «رد: النص»:\n<code>{escape(reply)}</code>")
            if sendable:
                rows.append([{"text": "📨 ابعت من حساب أحمد الشخصي", "callback_data": f"tell:{provider['id']}"}])
        rows.append([{"text": "⏹ وقف المحادثة", "callback_data": f"{STOP}:{provider['id']}"}])
    return "\n\n".join(parts), {"inline_keyboard": rows}


def show(provider_id: str, secrets: Secrets, store: LeadStore, task: str = "", fresh: bool = False,
         reply: str = "") -> bool:
    """يحدّث رسالة المعلن في الجروب. fresh، أو من ليس له رسالة: رسالة جديدة في آخر الجروب. يرمي RequestFailed."""
    provider = store.provider(provider_id)
    if not provider:
        return False
    text, buttons = card(provider, store.messages(provider_id), task, reply)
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
