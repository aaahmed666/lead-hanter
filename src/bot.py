"""البوت: يستقبل قرار المستخدم في كل طلب، وملاحظته، وينبّه الفريق حين يكتب لنا طالب.

لا يرد وحده أبدًا: يقترح الرد، ولا يخرج شيء إلا بضغطة من أحمد أو عاطف، وبالنص الظاهر لهما.
"""
import logging
import re
import threading
import time
from html import escape
from pathlib import Path

from .cards import (ACTIONS, MAX_CALLBACK, MAX_REPLY, can_send, card_text, inbound_reply, keyboard, offer,
                    shown_reply)
from .config import ROOT, Secrets
from .db import LeadStore
from .http import RequestFailed
from .lessons import remember
from .models import utc_now
from .notifier import call, send_text
from .provider_talk import OWNER, PROVIDER, RESUME, STOP, TASKS, US, ask_message, record, show
from .single import only_one, when_dashboard_stops
from .talks import STOPPED, TALK
from .talks import show as show_talk
from .telegram_reader import company_ready

log = logging.getLogger(__name__)
LOCK = ROOT / "data" / "bot.lock"
UPDATES = ["message", "callback_query", "business_message"]
POLL_SECONDS = 25
REST_SECONDS = 10
MAX_TEXT = 600
# المتحدث نفسه لا يكرر التنبيه مع كل سطر
QUIET_SECONDS = 600
STAGES = ("replied", "interested", "agreed", "done")
DECISIONS = {
    "replied": {"status": "replied"},
    "skip": {"status": "ignored"},
    "wrong": {"feedback": "irrelevant"},
    "undo": {"status": "new", "feedback": None, "stage_at": None, "assignee": None},
}
REPLY_TITLE = "رد مقترح، ولتغييره رد على الرسالة دي بـ «رد: النص»:"
CHAT = "chat:"  # في جدول cards: من كتب لنا، ليصله الرد
DRAFT_RE = re.compile(r"^\s*(رد|عرض)\s*[:：]\s*(.+)", re.DOTALL)
OFFER_HOW = "اكتب السعر والمدة ردًا على الكارت، كده:\nعرض: 200 ريال خلال 3 أيام"
QUEUED = "بتتبعت دلوقتي. الكارت هيتغير لما توصل."
NO_COMPANY = "الطلبة بنراسلهم من حساب الشركة بس، ولسه ما اتسجلش دخوله على الجهاز. انسخ الرد وابعته من حساب الشركة."
ALREADY = "الرسالة دي اتبعتت قبل كده أو في الطريق."
ASK_WHY = "اكتب السبب ردًا على الرسالة، وأسجله."


class Bot:
    def __init__(self, secrets: Secrets, db_path: Path, csv_path: Path, lessons_path: Path):
        self.secrets, self.lessons_path = secrets, lessons_path
        self.store = LeadStore(db_path, csv_path)
        self._alerted: dict[int, float] = {}
        for row in self.store.interrupted_sends(by_account=False):
            self.store.end_send(row["id"], "failed")

    def close(self) -> None:
        self.store.close()

    def handle(self, update: dict) -> None:
        if query := update.get("callback_query"):
            self.on_button(query)
        elif message := update.get("business_message"):
            self.on_business(message)
        elif message := update.get("message"):
            self.on_message(message)

    def is_team_chat(self, chat: dict) -> bool:
        return str(chat.get("id")) in (self.secrets.telegram_chat_id, self.secrets.telegram_owner_chat_id)

    def on_button(self, query: dict) -> None:
        message = query.get("message") or {}
        if not self.is_team_chat(message.get("chat") or {}):
            return
        action, _, lead_id = str(query.get("data", "")).partition(":")
        if action == "unfit" or (action[:3] == "ask" and action[3:] in tuple(TASKS)):
            return self.on_provider(query, action, lead_id)
        if action in (STOP, RESUME):
            return self.on_talk(query, action, lead_id)
        if action[:4] == "tell" and action[4:] in ("", *TASKS):
            return self.on_tell(query, action[4:], lead_id)
        if action in ("say", "mute") and lead_id.isdigit():
            return self.on_student(query, action, int(lead_id))
        if action == "dm":
            return self.on_answer_chat(query, lead_id)
        found = self.store.get(lead_id)
        if found and action == "offer":
            return self.answer(query, OFFER_HOW, show_alert=True)
        if found and action == "send":
            return self.on_send(query, *found)
        if action not in DECISIONS or not found:
            return self.answer(query, "الطلب ده مش موجود.")
        lead, before = found
        user = query["from"]
        if action != "undo" and before["status"] in STAGES:
            self.answer(query, "اترد عليه قبل كده.")
        else:
            self.store.decide(lead_id, **self._values(action, user, before))
            self.answer(query, ASK_WHY if action in ("skip", "wrong") else "تمام")
        state = "" if action == "undo" else f"{ACTIONS[action]}: {user.get('first_name', '')}"
        if action != "undo" and before["status"] in STAGES:
            state = ACTIONS["replied"]
        self.redraw(message, lead, state)

    def on_send(self, query: dict, lead, before: dict) -> None:
        """النص الظاهر في الكارت إلى كاتب الطلب. القارئ هو من يرسله."""
        text = shown_reply(query["message"])
        if before["status"] in STAGES:
            return self.answer(query, "اترد عليه قبل كده.")
        if not text or not can_send(lead.platform, lead.url):
            return self.answer(query, "الطلب ده ما ينفعش يتبعتله من هنا.")
        if not company_ready():
            return self.answer(query, NO_COMPANY, show_alert=True)
        queued = self.store.queue_send(lead.id, text, self.name_of(query["from"]), lead.url)
        self.answer(query, QUEUED if queued else ALREADY)

    def on_tell(self, query: dict, task: str, provider_id: str) -> None:
        """رسالة لمعلن، بالحساب الشخصي دائمًا."""
        provider, text = self.store.provider(provider_id), shown_reply(query["message"])
        allowed = ("new",) if task else ("asked", "quoted")
        if not provider or provider["status"] not in allowed:
            return self.answer(query, "المحادثة دي اتغيرت. راجع الكارت.")
        if not text or not can_send(provider["platform"], provider["url"]):
            return self.answer(query, "المعلن ده ما ينفعش يتبعتله من هنا.")
        queued = self.store.queue_send(f"{PROVIDER}{provider_id}", text, self.name_of(query["from"]),
                                       provider["url"], task or None)
        self.answer(query, QUEUED if queued else ALREADY)

    def on_student(self, query: dict, action: str, peer: int) -> None:
        """محادثة بدأت: إرسال النص الظاهر، أو إيقاف المتابعة."""
        talk, text = self.store.talk(peer), shown_reply(query["message"])
        if not talk or talk["status"] == STOPPED:
            return self.answer(query, "المتابعة دي متوقفة.")
        if action == "mute":
            self.store.set_talk(peer, STOPPED)
            self.answer(query, "وقفت، ومش هنكتب له تاني.")
            return show_talk(peer, self.secrets, self.store)
        queued = text and self.store.queue_send(f"{TALK}{peer}", text, self.name_of(query["from"]), "talk")
        self.answer(query, QUEUED if queued else ALREADY)

    def on_answer_chat(self, query: dict, peer: str) -> None:
        """من كتب للبوت أو لحساب الشركة يصله الرد من المكان نفسه."""
        message, text, by = query["message"], shown_reply(query["message"]), query["from"].get("first_name", "")
        sending = self.store.queue_send(f"{CHAT}{peer}", text, by, status="sending") if text else None
        if not sending:
            return self.answer(query, ALREADY)
        chat_id, _, connection = peer.partition(":")
        try:
            send_text(text, self.secrets, chat_id, **({"business_connection_id": connection} if connection else {}))
        except RequestFailed as exc:
            log.warning("telegram: لم يصل الرد: %s", exc)
            self.store.end_send(sending, "failed")
            return self.answer(query, "ما اتبعتتش. المس الاسم ورد من حسابك.", show_alert=True)
        self.store.end_send(sending, "sent")
        self.answer(query, "اتبعتت")
        self.edit(message, f"{escape(message['text'])}\n\n{_chat_link(peer)}\n<b>📨 اتبعت الرد: {escape(by)}</b>", {"inline_keyboard": []})

    def on_provider(self, query: dict, action: str, provider_id: str) -> None:
        """المستخدم هو من أرسل للمعلن؛ هنا يُسجَّل ذلك فقط."""
        if not self.store.provider(provider_id):
            return self.answer(query, "المعلن ده مش موجود.")
        by = self.name_of(query["from"])
        task = None if action == "unfit" else action[3:]
        done = self.store.answer_provider(provider_id, task, by, ask_message(task) if task else "")
        self.answer(query, "اتسجل" if done else "اتسجل قبل كده.")
        self.show_provider(provider_id)

    def on_talk(self, query: dict, action: str, provider_id: str) -> None:
        """إيقاف المتابعة مع معلن، أو الرجوع إليها."""
        if action == STOP:
            done, said = self.store.stop_provider(provider_id), "وقفت المحادثة، ومش هنكتب له تاني."
        else:
            done, said = self.store.resume_provider(provider_id), "رجعت المحادثة."
        self.answer(query, said if done else "اتسجل قبل كده.")
        self.show_provider(provider_id)

    def show_provider(self, provider_id: str) -> None:
        try:
            show(provider_id, self.secrets, self.store)
        except RequestFailed as exc:  # المحادثة محفوظة على أي حال
            log.warning("telegram: لم تظهر المحادثة في الجروب: %s", exc)

    def name_of(self, user: dict) -> str:
        return OWNER if str(user.get("id")) == self.secrets.telegram_owner_chat_id else user.get("first_name", "")

    def _values(self, action: str, user: dict, before: dict) -> dict:
        values = dict(DECISIONS[action])
        if action == "replied":
            values["stage_at"] = utc_now()
            if before["assignee"] is None and str(user["id"]) == self.secrets.telegram_owner_chat_id:
                values["assignee"] = OWNER
        return values

    def answer(self, query: dict, text: str, **options) -> None:
        try:
            call("answerCallbackQuery", self.secrets, callback_query_id=query["id"], text=text, **options)
        except RequestFailed as exc:  # ضغطة قديمة: القرار محفوظ على أي حال
            log.info("telegram: لم يظهر الرد على الزر: %s", exc)

    def redraw(self, message: dict, lead, state: str) -> None:
        self.edit(message, card_text(lead, state), keyboard(lead, bool(state)))

    def edit(self, message: dict, text: str, buttons: dict) -> None:
        try:
            call("editMessageText", self.secrets, chat_id=message["chat"]["id"], message_id=message["message_id"],
                 text=text, parse_mode="HTML", reply_markup=buttons,
                 link_preview_options={"is_disabled": True})
        except RequestFailed as exc:  # لم يتغير شيء، أو الرسالة قديمة
            log.info("telegram: لم تتغير الرسالة: %s", exc)

    def on_message(self, message: dict) -> None:
        chat, sender = message.get("chat") or {}, message.get("from") or {}
        if sender.get("is_bot"):
            return
        if self.is_team_chat(chat):
            self.on_note(message)
        elif chat.get("type") == "private" and not self.is_teammate(sender):
            self.alert(message, sender, "كتب للبوت")

    def on_note(self, message: dict) -> None:
        """رد على رسالة طلب: ملاحظة تُحفظ مع الطلب ومع الدروس."""
        chat_id, text = message["chat"]["id"], (message.get("text") or "").strip()
        card = (message.get("reply_to_message") or {}).get("message_id")
        lead_id = self.store.lead_of_card(chat_id, card) if card and text else None
        if lead_id and (new := DRAFT_RE.match(text)):
            return self.on_draft(message, card, lead_id, new[1], new[2].strip()[:MAX_REPLY])
        if lead_id and lead_id.startswith(PROVIDER):
            provider_id = lead_id.removeprefix(PROVIDER)
            side = record(provider_id, text, self.name_of(message.get("from") or {}), self.store)
            self.show_provider(provider_id)
            return self.confirm(message, "اتسجل ردنا في المحادثة." if side == US else
                                "اتسجل رد المعلن في المحادثة. لو فيه سعر، احفظه من صفحة «الأسعار».")
        found = self.store.get(lead_id) if lead_id else None
        if not found:
            return
        lead, before = found
        note = remember(self.lessons_path, lead, before, text)
        self.store.decide(lead.id, note="\n".join(filter(None, (before["note"], note)))[-1000:])
        self.confirm(message, "اتسجلت الملاحظة.")

    def on_draft(self, message: dict, card: int, lead_id: str, kind: str, text: str) -> None:
        """«رد:» أو «عرض:» يغيّر النص المقترح في الكارت، ولا يرسل."""
        shown = {"chat": message["chat"], "message_id": card}
        done = "اتغير النص في الكارت. راجعه واضغط الزر."
        if lead_id.startswith(CHAT):
            old = message["reply_to_message"]
            head = (old.get("text") or "").split(REPLY_TITLE)[0]
            peer = lead_id.removeprefix(CHAT)
            head = f"{escape(head.rstrip())}\n{_chat_link(peer)}"
            self.edit(shown, _with_reply(head, text), _chat_button(peer))
        elif lead_id.startswith(TALK):
            peer = int(lead_id.removeprefix(TALK))
            talk = self.store.talk(peer)
            found = self.store.get(talk["lead_id"]) if talk else None
            if not found or talk["status"] == STOPPED:
                return self.confirm(message, "المتابعة دي متوقفة.")
            show_talk(peer, self.secrets, self.store, reply=offer(found[0], text) if kind == "عرض" else text)
        elif lead_id.startswith(PROVIDER):
            provider = self.store.provider(lead_id.removeprefix(PROVIDER))
            if not provider or provider["status"] not in ("asked", "quoted"):
                return self.confirm(message, "ده للمعلن اللي بدأنا معاه كلام بس.")
            try:
                show(provider["id"], self.secrets, self.store, reply=text)
            except RequestFailed as exc:
                log.warning("telegram: لم تظهر المحادثة في الجروب: %s", exc)
        else:
            found = self.store.get(lead_id)
            if not found or found[1]["status"] in STAGES:
                return self.confirm(message, "الطلب ده اترد عليه قبل كده.")
            text = offer(found[0], text) if kind == "عرض" else text
            self.edit(shown, card_text(found[0], reply=text), keyboard(found[0], reply=text))
        self.confirm(message, done)

    def confirm(self, message: dict, text: str) -> None:
        send_text(text, self.secrets, str(message["chat"]["id"]),
                  reply_parameters={"message_id": message["message_id"]})

    def on_business(self, message: dict) -> None:
        """رسالة وصلت إلى حساب ربط صاحبه البوت به. في المحادثة الخاصة رقمها هو رقم الطرف الآخر."""
        chat, sender = message.get("chat") or {}, message.get("from") or {}
        if chat.get("type") == "private" and sender.get("id") == chat.get("id") and not self.is_teammate(sender):
            self.alert(message, sender, "كتب على حساب الشركة", message.get("business_connection_id", ""))

    def is_teammate(self, user: dict) -> bool:
        if str(user.get("id")) == self.secrets.telegram_owner_chat_id:
            return True
        try:
            member = call("getChatMember", self.secrets, chat_id=self.secrets.telegram_chat_id, user_id=user["id"])
        except RequestFailed:  # ليس في الجروب
            return False
        return (member or {}).get("status") in ("creator", "administrator", "member")

    def alert(self, message: dict, sender: dict, where: str, connection: str = "") -> None:
        """يصل إلى الجروب ولا يُحفظ. الاسم رابط يفتح محادثته."""
        now = time.monotonic()
        if now - self._alerted.get(sender["id"], -QUIET_SECONDS) < QUIET_SECONDS:
            return
        name = escape(sender.get("first_name") or "طالب")
        username = f" (@{escape(sender['username'])})" if sender.get("username") else ""
        text = escape((message.get("text") or message.get("caption") or "أرسل ملفًا أو صورة")[:MAX_TEXT])
        peer = f"{int(sender['id'])}:{connection}" if connection else str(int(sender["id"]))
        head = (f'🔔 <b>{where}</b>\n<a href="tg://user?id={int(sender["id"])}">{name}</a>{username}\n\n{text}'
                "\n\nالمس الاسم وردّ من حسابك، أو ابعت الرد المقترح.")
        sent = send_text(_with_reply(head, inbound_reply()), self.secrets, parse_mode="HTML",
                         reply_markup=_chat_button(peer))
        self.store.save_card(self.secrets.telegram_chat_id, sent["message_id"], f"{CHAT}{peer}")
        self._alerted[sender["id"]] = now


def _with_reply(head: str, reply: str) -> str:
    return f"{head}\n\n{REPLY_TITLE}\n<code>{escape(reply)}</code>"


def _chat_link(peer: str) -> str:
    """تعديل الرسالة يفقد رابط الاسم."""
    return f'<a href="tg://user?id={peer.partition(":")[0]}">افتح المحادثة</a>'


def _chat_button(peer: str) -> dict:
    data = f"dm:{peer}"
    fits = len(data.encode()) <= MAX_CALLBACK
    return {"inline_keyboard": [[{"text": "📨 ابعت الرد", "callback_data": data}]] if fits else []}


def poll(bot: Bot, stopped: threading.Event) -> int:
    offset = 0
    while not stopped.is_set():
        try:
            updates = call("getUpdates", bot.secrets, wait=POLL_SECONDS, offset=offset, timeout=POLL_SECONDS,
                           allowed_updates=UPDATES)
        except RequestFailed as exc:
            if exc.status == 401:
                log.error("telegram: توكن البوت مرفوض")
                return 2
            log.warning("telegram: البوت لا يستقبل الآن: %s", exc)
            stopped.wait(REST_SECONDS)
            continue
        for update in updates or []:
            offset = update["update_id"] + 1
            try:
                bot.handle(update)
            except Exception:  # رسالة واحدة لا توقف البقية
                log.exception("telegram: تعذر التعامل مع تحديث")
    return 0


def run(secrets: Secrets, db_path: Path, csv_path: Path, lessons_path: Path) -> int:
    if not secrets.telegram_bot_token or not secrets.telegram_chat_id:
        log.error("اربط بوت تيليجرام من لوحة التحكم أولًا")
        return 2
    with only_one(LOCK) as alone:
        if not alone:
            log.warning("telegram: البوت يعمل بالفعل")
            return 0
        stopped = threading.Event()
        when_dashboard_stops(stopped.set)
        bot = Bot(secrets, db_path, csv_path, lessons_path)
        log.info("telegram: البوت يستقبل")
        try:
            return poll(bot, stopped)
        finally:
            bot.close()
