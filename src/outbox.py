"""رسالة واحدة لشخص واحد، بعد ضغطة من الفريق على زر الإرسال. الرد التلقائي لمن رد علينا فقط، من talks.py.

البوت يضع الرسالة في جدول outbox، والقارئ يرسلها بحساب المستخدم لأنه وحده يفتح الجلسة.
"""
import asyncio
import logging
from datetime import datetime, timedelta, timezone
from pathlib import Path

from telethon.errors import (FloodWaitError, InputUserDeactivatedError, PeerFloodError, RPCError,
                             UserIsBlockedError, UserPrivacyRestrictedError)
from telethon.tl.types import InputPeerUserFromMessage, PeerChannel, User

from .cards import MESSAGE_URL_RE, SAUDI, card_text, followup_texts, keyboard
from .config import Secrets
from .db import LeadStore
from .http import RequestFailed
from .models import clean, utc_now
from .notifier import call, send_text
from .provider_talk import OWNER, PROVIDER, show
from .talks import AUTO, OPEN, STOPPED, TALK, WAITING
from .talks import show as show_talk

log = logging.getLogger(__name__)
CHECK_SECONDS = 3
AUTO_WAIT = 20  # من يكتب على عدة رسائل يكملها قبل الرد
SENT = "📨 اتبعتت الرسالة"
STOPPED_BY_TELEGRAM = "تيليجرام أوقف مراسلة ناس جديدة من الحساب، فالأداة هتستنى كام يوم. ممكن ترد بنفسك"
UNSURE = "القارئ وقف وهو بيبعت. افتح المحادثة واتأكد هي وصلت ولا لأ"
REASONS = {UserPrivacyRestrictedError: "قافل الرسايل من اللي ما يعرفهمش", UserIsBlockedError: "عامل لنا حظر",
           InputUserDeactivatedError: "حسابه اتقفل"}


class CannotSend(Exception):
    """سببها يظهر للفريق كما هو."""


async def author_of(client, url: str):
    """كاتب رسالة الجروب. لا يُحفظ اسمه ولا رقمه."""
    match = MESSAGE_URL_RE.fullmatch(url)
    if not match:
        raise CannotSend("الرابط مش رسالة في جروب")
    try:
        group = await client.get_input_entity(PeerChannel(int(match[1]))) if match[1] else await client.public_group(match[2])
        message = await client.get_messages(group, ids=int(match[3]))
    except (ValueError, PermissionError) as exc:  # جروب لم ينضم إليه الحساب
        raise CannotSend("الحساب مش عضو في الجروب ده") from exc
    if not message:
        raise CannotSend("رسالته اتمسحت من الجروب")
    writer = await message.get_sender()
    if not isinstance(writer, User) or writer.bot or writer.deleted or writer.is_self:
        raise CannotSend("كاتب الرسالة مش حساب شخص")
    # في جروب لم ينضم إليه الحساب لا يصل عنوان الكاتب، فيُعرف من رسالته
    return await message.get_input_sender() or InputPeerUserFromMessage(group, message.id, writer.id)


class Sender:
    """to_students: حساب الشركة، للطلاب وحدهم. غيره: الحساب الشخصي، للمعلنين وحدهم."""

    def __init__(self, client, config: dict, secrets: Secrets, db_path: Path, csv_path: Path, to_students: bool):
        self.to_students = to_students
        self.client, self.settings, self.secrets = client, config["telegram_sender"], secrets
        self.paths = (db_path, csv_path)

    def _store(self, use):
        store = LeadStore(*self.paths)
        try:
            return use(store)
        finally:
            store.close()

    def refusal(self, store: LeadStore, row: dict, now: datetime) -> str | None:
        """ما تغيّر بعد الضغطة: رسالة قديمة، أو محادثة أوقفها زميل، أو حد اليوم."""
        if now - datetime.fromisoformat(row["at"]) > timedelta(minutes=self.settings["expire_minutes"]):
            return "القارئ كان واقف وقت الضغطة. اضغط تاني"
        if row["target"].startswith(PROVIDER):
            provider = store.provider(row["target"].removeprefix(PROVIDER))
            if not provider or provider["status"] == "closed":
                return "المحادثة متوقفة"
        elif row["target"].startswith(TALK):
            talk = store.talk(int(row["target"].removeprefix(TALK)))
            if not talk or talk["status"] == STOPPED or (row["by"] == AUTO and talk["status"] != OPEN):
                return "المحادثة متوقفة"
        elif not (found := store.get(row["target"])) or found[1]["status"] not in ("new", "reviewed"):
            return "حد من الفريق قرر فيه قبل ما تطلع"
        midnight = now.astimezone(SAUDI).replace(hour=0, minute=0, second=0, microsecond=0)
        # المنع لمراسلة الغرباء، ومن رد علينا ليس غريبًا
        if not row["target"].startswith(TALK) and store.stopped_since(now - timedelta(days=self.settings["rest_days"])):
            return STOPPED_BY_TELEGRAM
        sent, _ = store.sent_since(midnight, self.to_students)
        if not row["target"].startswith(TALK) and sent >= self.settings["per_day"]:
            return f"وصلنا حد اليوم، {self.settings['per_day']} رسالة"
        return None

    async def send_next(self, now: datetime) -> bool:
        """True إذا خرجت رسالة، فينتظر قبل التالية."""
        row = self._store(lambda store: store.next_send(
            (now - timedelta(seconds=AUTO_WAIT)).isoformat(timespec="seconds"), self.to_students))
        if not row:
            return False
        if reason := self._store(lambda store: self.refusal(store, row, now)):
            await self._failed(row, reason)
            return False
        status, target = "failed", row["target"]
        try:
            if target.startswith(TALK):
                person = await self.client.get_input_entity(int(target.removeprefix(TALK)))
            else:
                person = await author_of(self.client, row["url"])
                if self.to_students and self._store(lambda store: store.talk(person.user_id)):
                    raise CannotSend("كلمناه قبل كده من طلب تاني")
            sent_id = await self.client.send_private(person, row["text"])
        except CannotSend as exc:
            reason = str(exc)
        except ValueError:
            reason = "مش لاقي المحادثة"
        except (FloodWaitError, PeerFloodError) as exc:
            log.warning("outbox: أوقف تيليجرام الإرسال اليوم: %s", type(exc).__name__)
            status, reason = "stopped", STOPPED_BY_TELEGRAM
        except RPCError as exc:
            log.warning("outbox: رفض تيليجرام الرسالة: %s", type(exc).__name__)
            reason = REASONS.get(type(exc), "تيليجرام رفض الرسالة")
        except (OSError, asyncio.TimeoutError):  # قد تكون وصلت قبل انقطاع الشبكة
            reason = UNSURE
        else:
            await asyncio.to_thread(self._store, lambda store: finish(row, self.secrets, store, person.user_id, sent_id))
            return True
        await self._failed(row, reason, status)
        return False

    async def _failed(self, row: dict, reason: str, status: str = "failed") -> None:
        await asyncio.to_thread(self._store, lambda store: fail(row, reason, self.secrets, store, status))

    async def run(self) -> None:
        """يعمل ما دام القارئ يعمل. خطؤه لا يوقف القراءة."""
        for row in self._store(lambda store: store.interrupted_sends(by_account=True)):
            if row["target"].startswith(PROVIDER) is self.to_students:
                continue
            await self._failed(row, UNSURE)
        while True:
            pause = CHECK_SECONDS
            try:
                if await self.send_next(datetime.now(timezone.utc)):
                    pause = self.settings["gap_seconds"]
            except Exception:
                log.exception("outbox: تعذر الإرسال")
            await asyncio.sleep(pause)


def finish(row: dict, secrets: Secrets, store: LeadStore, peer: int, sent_id: int) -> None:
    """وصلت الرسالة: تُسجل، ثم يتغير الكارت."""
    store.end_send(row["id"], "sent")
    target, by = row["target"], row["by"]
    if target.startswith(PROVIDER):
        provider_id = target.removeprefix(PROVIDER)
        if not (row["task"] and store.answer_provider(provider_id, row["task"], by, row["text"])):
            store.add_message(provider_id, "us", clean(row["text"]), by)
        try:
            show(provider_id, secrets, store)
        except RequestFailed as exc:
            log.warning("outbox: لم تظهر المحادثة في الجروب: %s", exc)
        return
    if target.startswith(TALK):
        store.say(peer, clean(row["text"]), by)
        if by != AUTO:
            store.set_talk(peer, OPEN)
        elif row["text"] == followup_texts()["ack"]:  # التفاصيل عندنا، والباقي للفريق
            store.set_talk(peer, WAITING)
        return show_talk(peer, secrets, store)
    found = store.get(target)
    if not found:
        return
    store.open_talk(peer, target, clean(row["text"]), by, sent_id)
    lead, before = found
    store.decide(target, status="replied", stage_at=utc_now(),
                 assignee=before["assignee"] or (OWNER if by == OWNER else None))
    state = f"{SENT}{'' if by == OWNER else f' ({by})'}:\n{row['text']}"
    for chat_id, message_id in store.cards_of(target):
        try:
            call("editMessageText", secrets, chat_id=chat_id, message_id=message_id, text=card_text(lead, state),
                 parse_mode="HTML", reply_markup=keyboard(lead, True), link_preview_options={"is_disabled": True})
        except RequestFailed as exc:
            log.info("telegram: لم تتغير الرسالة: %s", exc)


def fail(row: dict, reason: str, secrets: Secrets, store: LeadStore, status: str = "failed") -> None:
    store.end_send(row["id"], status)
    if row["by"] == AUTO:  # توقفت المحادثة أو تولاها الفريق: لا خبر فيها إلا إذا بقيت تلقائية
        peer = int(row["target"].removeprefix(TALK))
        if (talk := store.talk(peer)) and talk["status"] == OPEN:
            store.set_talk(peer, WAITING)
            show_talk(peer, secrets, store, fresh=True)
        return
    cards = store.cards_of(row["target"])
    reply = {"reply_parameters": {"message_id": cards[-1][1], "allow_sending_without_reply": True}} if cards else {}
    try:
        send_text(f"❌ الرسالة ما اتبعتتش: {reason}.", secrets, cards[-1][0] if cards else "", **reply)
    except RequestFailed as exc:
        log.warning("outbox: لم يصل سبب الفشل إلى الجروب: %s", exc)
