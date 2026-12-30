"""متابعة من راسلناه من الجروبات حين يرد علينا في الخاص.

الرد التلقائي من نصوص جاهزة فقط: تعريف بالخدمات، وسؤال عن المطلوب، والسعر المبدئي، وتأكيد وصول التفاصيل. كل نص مرة واحدة للشخص.
السعر النهائي، وأي سؤال آخر، ينتظر الفريق. ومن أرسل رقم جواله يُحفظ مع طلبه، ويكمل معه الفريق. ولا تُقرأ أي محادثة خاصة لم نبدأها من زر الإرسال.
"""
import asyncio
import logging
from html import escape
from pathlib import Path

from .cards import followup_texts, saudi_time
from .config import Secrets
from .db import LeadStore
from .http import RequestFailed
from .matching import contains_any
from .models import clean, mobile_in, normalize
from .notifier import call, send_text

log = logging.getLogger(__name__)
TALK = "talk:"  # في جدولي cards و outbox
AUTO = "auto"
OPEN, WAITING, MANUAL, STOPPED = "open", "waiting", "manual", "stopped"
MAX_SHOWN = 2800
CATCH_UP = 20
SHORT = 5  # «ما ابي» وحدها رفض، وفي جملة طويلة قد تكون شرحًا
NO_TEXT = "[أرسل ملفًا أو صورة]"
STATES = {OPEN: "🤖 المتابعة تلقائية.", WAITING: "✋ محتاج ردك أنت.",
          MANUAL: "👤 حد من الفريق بيكلمه، فالرد التلقائي وقف.", STOPPED: "⏹ المتابعة وقفت، ومش هنكتب له تاني."}
LEFT_NUMBER = "📱 ساب رقمه. هتلاقيه في صفحة المتابعة، كلمه واتساب."
HOW = "<i>للرد: رد على الرسالة دي بـ «رد: النص» أو «عرض: 200 ريال خلال 3 أيام»، وبعدها اضغط ابعت</i>"


def decide(text: str, words: dict) -> tuple[str, str]:
    """الحالة بعد رسالته، ومفتاح الرد التلقائي إن وُجد. ما لم يُفهم ينتظر الفريق."""
    if contains_any(text, words["stop"]):
        return (STOPPED if len(text.split()) <= SHORT else WAITING), ""
    if text == NO_TEXT or contains_any(text, words["ask_team"]):
        return WAITING, ""
    if contains_any(text, words.get("price", [])):
        return OPEN, "price"
    if contains_any(text, words["services"]):
        return OPEN, "services"
    said = normalize(text).replace("،", " ").replace(".", " ").split()
    simple = {word for phrase in words["simple"] for word in normalize(phrase).split()}
    if said and all(word in simple for word in said):
        return OPEN, "intake"
    if "?" in text or "؟" in text or contains_any(text, words["question"]):
        return WAITING, ""
    return OPEN, "ack"


def card(talk: dict, lead, messages: list[dict], reply: str = "",
         has_number: bool = False) -> tuple[str, dict]:
    lines, size = [], 0
    for one in reversed(messages):
        by = {AUTO: "رد تلقائي", "owner": "", None: ""}.get(one["by"], one["by"])
        who = "الطالب" if one["side"] == "them" else f"إحنا ({escape(by)})" if by else "إحنا"
        line = f"<b>{who}</b> {saudi_time(one['at'])}\n<blockquote>{escape(one['text'][:600])}</blockquote>"
        size += len(line)
        if lines and size > MAX_SHOWN:
            break
        lines.append(line)
    link = f"tg://user?id={talk['peer']}"
    parts = [f"💬💬💬 <b><a href='{link}'>محادثة مع طالب</a></b>\n{escape(lead.text[:200])}", "\n".join(reversed(lines)),
             f"<b>{STATES[talk['status']]}</b>"]
    if has_number:
        parts.append(f"<b>{LEFT_NUMBER}</b>")
    rows = []
    if talk["status"] == STOPPED:
        return "\n\n".join(parts), {"inline_keyboard": []}
    if reply:
        parts.append(f"الرد اللي هيتبعت:\n<code>{escape(reply)}</code>")
        rows.append([{"text": "📨 ابعت الرد", "callback_data": f"say:{talk['peer']}"}])
    parts.append(HOW)
    rows.append([{"text": "⏹ وقف المتابعة", "callback_data": f"mute:{talk['peer']}"}])
    return "\n\n".join(parts), {"inline_keyboard": rows}


def show(peer: int, secrets: Secrets, store: LeadStore, fresh: bool = False, reply: str = "") -> None:
    talk = store.talk(peer)
    found = store.get(talk["lead_id"]) if talk else None
    if not found:
        return
    text, buttons = card(talk, found[0], store.talk_messages(peer), reply, store.has_contact(talk["lead_id"]))
    options = {"text": text, "parse_mode": "HTML", "reply_markup": buttons}
    old = store.cards_of(f"{TALK}{peer}")
    try:
        if old and not fresh:
            chat_id, message_id = old[-1]
            call("editMessageText", secrets, chat_id=chat_id, message_id=message_id, **options)
            return
        sent = send_text(secrets=secrets, **options)
        store.save_card(secrets.telegram_chat_id, sent["message_id"], f"{TALK}{peer}")
    except RequestFailed as exc:  # المحادثة محفوظة على أي حال
        log.warning("talks: لم تظهر المحادثة في الجروب: %s", exc)


def receive(peer: int, message_id: int, text: str, words: dict, secrets: Secrets, store: LeadStore) -> None:
    talk = store.talk(peer)
    said = clean(text)[:600] or NO_TEXT
    if not talk or not store.hear(peer, message_id, said):  # وصلت من قبل
        return
    if talk["status"] == STOPPED:
        return
    if number := mobile_in(text):  # أرسله بنفسه لنكلمه، فالباقي للفريق
        store.save_contact(talk["lead_id"], number)
        if talk["status"] == OPEN:
            store.set_talk(peer, WAITING)
    elif talk["status"] == OPEN:
        status, key = decide(said, words)
        if status != OPEN:
            store.set_talk(peer, status)
        elif not store.queue_send(f"{TALK}{peer}", followup_texts()[key], AUTO, "talk"):
            if not store.has_queued(f"{TALK}{peer}"):  # قلناه من قبل، فالباقي للفريق
                store.set_talk(peer, WAITING)
    show(peer, secrets, store, fresh=True)


class Talks:
    def __init__(self, client, config: dict, secrets: Secrets, db_path: Path, csv_path: Path):
        self.client, self.words, self.secrets = client, config["followup"], secrets
        self.paths = (db_path, csv_path)

    def _store(self, use):
        store = LeadStore(*self.paths)
        try:
            return use(store)
        finally:
            store.close()

    async def on_private(self, event) -> None:
        try:
            if event.is_private:
                await self.on_incoming(event.chat_id, event.message)
        except Exception:
            log.exception("talks: تعذرت متابعة رد")

    async def on_incoming(self, peer: int, message) -> None:
        if not await asyncio.to_thread(self._store, lambda store: store.talk(peer)):
            return  # محادثة لا تخصنا: لا يُنظر في نصها
        await asyncio.to_thread(self._store, lambda store: receive(
            peer, message.id, message.message or "", self.words, self.secrets, store))

    async def on_outgoing(self, event) -> None:
        """كتب له صاحب الحساب بيده: يسكت الرد التلقائي."""
        try:
            if event.is_private:
                await asyncio.to_thread(self._store, lambda store: self._by_hand(
                    store, event.chat_id, event.message.message or NO_TEXT))
        except Exception:
            log.exception("talks: تعذر تسجيل رد مكتوب باليد")

    def _by_hand(self, store: LeadStore, peer: int, text: str) -> None:
        talk = store.talk(peer)
        if not talk or store.has_sent(peer, text):
            return
        store.say(peer, clean(text)[:600], "owner")
        if talk["status"] != STOPPED:
            store.set_talk(peer, MANUAL)
        show(peer, self.secrets, store)

    async def catch_up(self) -> None:
        """ما كتبوه والقارئ متوقف."""
        for talk in self._store(lambda store: store.active_talks()):
            try:
                new = [one async for one in self.client.iter_messages(talk["peer"], limit=CATCH_UP,
                                                                     min_id=talk["last_id"])]
            except (ValueError, PermissionError):
                continue
            for message in reversed(new):
                if not message.out:
                    await self.on_incoming(talk["peer"], message)
