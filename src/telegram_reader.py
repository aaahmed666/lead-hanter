"""قراءة الجروبات الجامعية التي انضم إليها المستخدم بحسابه، عبر API تيليجرام الرسمي.

لا يكتب في جروب أبدًا. الرسالة الأولى تخرج من outbox.py بعد ضغطة من الفريق، ومن رد عليها يتابعه talks.py.
"""
import asyncio
import getpass
import logging
import os
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

from dotenv import set_key
from telethon import TelegramClient, events
from telethon.errors import RPCError, UsernameInvalidError, UsernameNotOccupiedError
from telethon.tl.functions.channels import JoinChannelRequest
from telethon.tl.functions.contacts import ResolveUsernameRequest, SearchRequest
from telethon.tl.functions.messages import SendMessageRequest
from telethon.tl.types import InputPeerUser, InputPeerUserFromMessage, UpdateMessageID
from telethon.utils import get_input_peer

from .classify import university_of
from .config import ROOT, Secrets
from .db import LeadStore
from .groups import Joiner
from .matching import contains_any
from .models import Lead
from .notifier import send_digest, tell_team
from .outbox import Sender
from .providers import offers_in
from .scoring import evaluate, is_club, is_excluded, is_relevant
from .single import only_one, when_dashboard_stops
from .talks import Talks

log = logging.getLogger(__name__)
SESSION = ROOT / "data" / "telegram"  # يضيف Telethon اللاحقة .session
# الحساب الذي يراسل الطلاب. قد يكون رقم صاحب الشركة نفسه، بموافقته في 29 ديسمبر 2026
COMPANY_SESSION = ROOT / "data" / "telegram-company"
NEW_SESSION = ROOT / "data" / "telegram-company-new"  # حتى ينتهي الدخول
COMPANY_CHECK_SECONDS = 20
LOCK = ROOT / "data" / "telegram.lock"
SOURCE = "telegram_reader"


class NotReady(Exception):
    pass


class ReadOnlyClient(TelegramClient):
    """يرفض أي طلب غير القراءة قبل أن يغادر الجهاز: لا إرسال ولا تعديل.

    الانضمام من join_group وحدها، والرسالة الخاصة من send_private وحدها.
    """

    async def __call__(self, request, *args, **kwargs):
        for one in request if isinstance(request, (list, tuple)) else [request]:
            if not type(one).__name__.startswith("Get"):
                raise PermissionError(f"قراءة فقط: {type(one).__name__}")
        return await super().__call__(request, *args, **kwargs)

    async def search_groups(self, words: str) -> list:
        return (await super().__call__(SearchRequest(q=words, limit=50))).chats

    async def public_group(self, username: str):
        """جروب عام بالاسم، ولو لم ينضم إليه الحساب. يرمي ValueError."""
        try:
            found = await super().__call__(ResolveUsernameRequest(username))
        except (UsernameInvalidError, UsernameNotOccupiedError) as exc:
            raise ValueError(username) from exc
        if not found.chats:
            raise ValueError(username)
        return get_input_peer(found.chats[0])

    async def join_group(self, group) -> None:
        await super().__call__(JoinChannelRequest(await self.get_input_entity(group)))

    async def send_private(self, person, text: str) -> int:
        """يعيد رقم الرسالة: ما قبلها في المحادثة قديم ولا يُقرأ."""
        if not isinstance(person, (InputPeerUser, InputPeerUserFromMessage)):
            raise PermissionError("لا كتابة في الجروبات")
        result = await super().__call__(SendMessageRequest(person, text, no_webpage=True))
        ids = [one.id for one in getattr(result, "updates", []) if isinstance(one, UpdateMessageID)]
        return ids[0] if ids else getattr(result, "id", 0)


def is_student_group(chat, settings: dict) -> bool:
    """بالاسم، فيدخل كل جروب جامعي ينضم إليه المستخدم لاحقًا. المحادثات الخاصة ليست منها."""
    title = getattr(chat, "title", None)
    is_group = bool(title) and not getattr(chat, "broadcast", False)
    return is_group and contains_any(title, settings["group_words"])


def message_url(chat, message_id: int) -> str:
    """رابط الجروب الخاص يفتح لأعضائه فقط."""
    username = getattr(chat, "username", None)
    return f"https://t.me/{username}/{message_id}" if username else f"https://t.me/c/{chat.id}/{message_id}"


def to_lead(chat, message, config: dict) -> Lead | None:
    """الطلبات وحدها. باقي كلام الجروب لا يُحفظ، ولا اسم الكاتب ولا حسابه."""
    settings, text = config["telegram_reader"], message.message or ""
    if not text or len(text) > settings["max_chars"]:  # الرسائل الطويلة إعلانات في الغالب
        return None
    if (not is_relevant(text, config["keywords"] + settings["keywords"]) or is_club(text, config)
            or is_excluded(text, config.get("exclude_keywords") or [])):
        return None
    url = message_url(chat, message.id)
    lead = Lead("telegram", text, url, message.date.isoformat(timespec="seconds"), query=SOURCE,
                author=str(message.sender_id) if getattr(message, "sender_id", None) else None)
    lead.university = university_of(text, url, config) or university_of(chat.title, "", config)
    evaluate(lead, config)
    return None if lead.intent == "mention" else lead


def to_offer(chat, message) -> list[Lead]:
    """إعلان خدمة في الجروب، بلا اسم صاحبه ولا رقمه."""
    text = message.message or ""
    return [Lead("telegram", text, message_url(chat, message.id), message.date.isoformat(timespec="seconds"),
                 query=SOURCE)] if text else []


def save_offers(offers: list[tuple[str, Lead]], db_path: Path, csv_path: Path) -> None:
    store = LeadStore(db_path, csv_path)
    try:
        store.save_providers(offers)
    finally:
        store.close()


def deserves_alert(lead: Lead, config: dict) -> bool:
    if lead.service == "respondents" or lead.country not in (None, "sa"):
        return False
    return lead.score >= config["min_score"] or contains_any(lead.text, config["telegram_reader"]["always_alert"])


def save(lead: Lead, config: dict, secrets: Secrets, db_path: Path, csv_path: Path) -> bool:
    store = LeadStore(db_path, csv_path)
    try:
        added = store.save_new([lead])
        if added and deserves_alert(lead, config):
            send_digest(added, secrets, store)
        return bool(added)
    finally:
        store.close()


class Reader:
    def __init__(self, client, config: dict, secrets: Secrets, db_path: Path, csv_path: Path):
        self.client, self.config = client, config
        self._save_args = (config, secrets, db_path, csv_path)
        self._saving = asyncio.Lock()

    async def handle(self, chat, message) -> bool:
        lead = to_lead(chat, message, self.config)
        if not lead:
            if offers := offers_in(to_offer(chat, message), self.config):
                async with self._saving:
                    await asyncio.to_thread(save_offers, offers, *self._save_args[2:])
            return False
        async with self._saving:  # الإرسال يأخذ وقتًا، ولا يجب أن يوقف استقبال الرسائل
            return await asyncio.to_thread(save, lead, *self._save_args)

    async def on_message(self, event) -> None:
        try:
            if not event.is_group:
                return
            chat = await event.get_chat()
            if is_student_group(chat, self.config["telegram_reader"]) and await self.handle(chat, event.message):
                log.info("telegram: طلب جديد من جروب")
        except Exception:
            log.exception("telegram: تعذرت قراءة رسالة")

    async def catch_up(self) -> None:
        """ما كُتب والقارئ متوقف. المحفوظ من قبل لا يتكرر."""
        settings = self.config["telegram_reader"]
        groups = added = 0
        async for dialog in self.client.iter_dialogs():
            if not is_student_group(dialog.entity, settings):
                continue
            groups += 1
            added += await self.read_recent(dialog.entity)
        log.info("telegram: يقرأ %d جروب، و%d طلب جديد من آخر %d ساعة", groups, added, settings["catch_up_hours"])

    async def read_recent(self, chat) -> int:
        settings, added = self.config["telegram_reader"], 0
        since = datetime.now(timezone.utc) - timedelta(hours=settings["catch_up_hours"])
        async for message in self.client.iter_messages(chat, limit=settings["catch_up_messages"]):
            if message.date < since:
                break
            added += await self.handle(chat, message)
        return added


def _credentials(secrets: Secrets) -> tuple[int, str]:
    if not secrets.telegram_api_id.isdigit() or not secrets.telegram_api_hash:
        raise NotReady("سجّل دخول تيليجرام أولًا: python main.py --telegram-login")
    return int(secrets.telegram_api_id), secrets.telegram_api_hash


async def _read_all(reader: Reader, client) -> None:
    await reader.catch_up()
    await client.run_until_disconnected()


def company_ready() -> bool:
    return COMPANY_SESSION.with_suffix(".session").exists()


async def _run_company(config: dict, secrets: Secrets, db_path: Path, csv_path: Path) -> None:
    """يراسل الطلاب ويتابع من رد منهم. غيابه أو خطؤه لا يوقف القراءة."""
    if not company_ready():
        return
    client = ReadOnlyClient(str(COMPANY_SESSION), *_credentials(secrets))
    try:
        await client.connect()
        if not await client.is_user_authorized():
            log.error("telegram: انتهى دخول حساب الشركة. أعد: python main.py --telegram-login --company")
            return
        talks = Talks(client, config, secrets, db_path, csv_path)
        client.add_event_handler(talks.on_private, events.NewMessage(incoming=True))
        client.add_event_handler(talks.on_outgoing, events.NewMessage(outgoing=True))
        await talks.catch_up()
        log.info("telegram: حساب الشركة جاهز لمراسلة الطلاب")
        await Sender(client, config, secrets, db_path, csv_path, to_students=True).run()
    except Exception:
        log.exception("telegram: توقف حساب الشركة")
    finally:
        await client.disconnect()


async def _keep_company(*args) -> None:
    """يبدأ حساب الشركة بعد دخوله أو تغييره، دون إعادة تشغيل."""
    path, tried = COMPANY_SESSION.with_suffix(".session"), None
    while True:
        if company_ready() and path.stat().st_ino != tried:
            tried = path.stat().st_ino
            await _run_company(*args)
        await asyncio.sleep(COMPANY_CHECK_SECONDS)


async def _listen(config: dict, secrets: Secrets, db_path: Path, csv_path: Path) -> None:
    client = ReadOnlyClient(str(SESSION), *_credentials(secrets))
    await client.connect()
    try:
        if not await client.is_user_authorized():
            raise NotReady("انتهى دخول تيليجرام. أعد: python main.py --telegram-login")
        reader = Reader(client, config, secrets, db_path, csv_path)
        client.add_event_handler(reader.on_message, events.NewMessage(incoming=True))
        loop, stopped = asyncio.get_running_loop(), asyncio.Event()

        def stop() -> None:
            try:
                loop.call_soon_threadsafe(stopped.set)
            except RuntimeError:  # انتهى القارئ قبلها
                pass
        when_dashboard_stops(stop)
        working = asyncio.create_task(_read_all(reader, client))

        async def joined(chat) -> None:
            await asyncio.to_thread(tell_team, f"👥 اشتركت في جروب تيليجرام جديد: {chat.title}", secrets)
            await reader.read_recent(chat)
        joining = asyncio.create_task(Joiner(client, config, db_path, csv_path, joined).run())
        sending = asyncio.create_task(Sender(client, config, secrets, db_path, csv_path, to_students=False).run())
        company = asyncio.create_task(_keep_company(config, secrets, db_path, csv_path))
        stopping = asyncio.create_task(stopped.wait())
        await asyncio.wait({working, stopping}, return_when=asyncio.FIRST_COMPLETED)
        stopping.cancel()
        joining.cancel()
        sending.cancel()
        company.cancel()
        await asyncio.gather(company, return_exceptions=True)  # يغلق جلسته
        if working.done():
            await working
        else:
            working.cancel()
    finally:
        await client.disconnect()


def listen(config: dict, secrets: Secrets, db_path: Path, csv_path: Path) -> int:
    with only_one(LOCK) as alone:
        if not alone:
            log.warning("telegram: القارئ يعمل بالفعل")
            return 0
        try:
            asyncio.run(_listen(config, secrets, db_path, csv_path))
            return 0
        except NotReady as exc:
            log.error("%s", exc)
            return 2


def international(phone: str) -> str:
    """يضيف كود مصر أو السعودية إلى رقم جوال محلي. فارغ إذا لم يُعرف الرقم."""
    digits = re.sub(r"[^0-9+]", "", phone)
    if re.fullmatch(r"(\+|00)[1-9]\d{7,14}", digits):
        return re.sub(r"^00", "+", digits)
    for local, code in ((r"(?:20)?0?(1[0125]\d{8})", "+20"), (r"(?:966)?0?(5\d{8})", "+966")):
        if match := re.fullmatch(local, digits):
            return code + match[1]
    return ""


def ask_phone() -> str:
    while not (phone := international(input("رقمك في تيليجرام: "))):
        print("الرقم غير صحيح. اكتبه بكود الدولة، مثل +20 أو +966.")
    return phone


async def _login(session: Path, api_id: int, api_hash: str) -> str:
    client = TelegramClient(str(session), api_id, api_hash)
    # كلمة سر التحقق بخطوتين لا تظهر أثناء الكتابة ولا تُحفظ
    await client.start(phone=ask_phone,
                       code_callback=lambda: input("الكود الذي وصلك في تيليجرام: ").strip(),
                       password=lambda: getpass.getpass("كلمة سر التحقق بخطوتين: "))
    try:
        me = await client.get_me()
        return me.first_name or "بلا اسم"
    finally:
        await client.disconnect()


def login(secrets: Secrets, env_path: Path = ROOT / ".env", company: bool = False) -> int:
    """يعمل في الطرفية فقط، والمستخدم هو من يكتب كل شيء."""
    api_id, api_hash = secrets.telegram_api_id, secrets.telegram_api_hash
    if not api_id or not api_hash:
        print("افتح https://my.telegram.org ثم API development tools، وانسخ القيمتين هنا.")
        api_id, api_hash = input("api_id: ").strip(), getpass.getpass("api_hash (لن يظهر): ").strip()
        if not api_id.isdigit() or not api_hash:
            print("القيمتان غير صحيحتين. أعد المحاولة.")
            return 2
        env_path.touch(mode=0o600, exist_ok=True)
        env_path.chmod(0o600)
        set_key(env_path, "TELEGRAM_API_ID", api_id, quote_mode="never")
        set_key(env_path, "TELEGRAM_API_HASH", api_hash, quote_mode="never")
    SESSION.parent.mkdir(exist_ok=True)
    os.umask(0o077)  # ملف الجلسة يفتح الحساب، فلا يقرؤه غير صاحب الجهاز
    if company:
        print("ادخل بالرقم الذي يراسل الطلاب.")
        NEW_SESSION.with_suffix(".session").unlink(missing_ok=True)
    with only_one(LOCK):  # القارئ لا يفتح ملف الجلسة أثناء الدخول
        try:
            name = asyncio.run(_login(NEW_SESSION if company else SESSION, int(api_id), api_hash))
        except RPCError as exc:
            print(f"رفض تيليجرام الدخول: {exc}. شغّل الأمر مرة أخرى.")
            return 2
    if company:
        os.replace(NEW_SESSION.with_suffix(".session"), COMPANY_SESSION.with_suffix(".session"))
    print(f"تم الدخول باسم {name}. القارئ سيبدأ وحده من اللوحة خلال دقيقة.")
    return 0
