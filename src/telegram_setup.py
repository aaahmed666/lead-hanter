"""ربط بوت Telegram من لوحة التحكم: التحقق من التوكن، ثم معرفة محادثة المستخدم، ثم رسالة تجربة."""
import re
import secrets as random
from datetime import datetime, timedelta, timezone
from pathlib import Path

from dotenv import set_key

from .cards import SAUDI, can_send
from .config import ROOT, Secrets, load_config
from .db import LeadStore
from .http import RequestFailed, request_json
from .notifier import send_digest, tell_team
from .provider_talk import PROVIDER, TASKS, ask_message, record, show

ENV_PATH = ROOT / ".env"
MAX_TEXT = 3900
DAILY = "تلقائي"
NOTES = {"done": "✅", "need": "✋ محتاج منك:"}
TOKEN_RE = re.compile(r"\d{6,12}:[\w-]{30,50}")
WELCOME = "تم الربط. ستصلك هنا الطلبات القوية فور أن تجدها الأداة."
TEST = "رسالة تجربة: التنبيهات تعمل."


class SetupError(Exception):
    """code يصل إلى لوحة التحكم كما هو، وله ترجمة هناك."""


def _call(token: str, method: str, **params) -> dict:
    try:
        return request_json("POST", f"https://api.telegram.org/bot{token}/{method}", json=params)["result"]
    except RequestFailed as exc:
        raise SetupError("telegram_token_invalid" if exc.status in (401, 404) else "telegram_unreachable") from exc


def _save(key: str, value: str, path: Path) -> None:
    path.touch(mode=0o600, exist_ok=True)
    path.chmod(0o600)
    set_key(path, key, value, quote_mode="never")


def save_token(token: str, path: Path) -> dict:
    """يعيد اسم البوت ورمز البداية؛ الرمز يمنع ربط شخص آخر راسل البوت."""
    token = token.strip()
    if not TOKEN_RE.fullmatch(token):
        raise SetupError("telegram_token_invalid")
    bot = _call(token, "getMe")
    _save("TELEGRAM_BOT_TOKEN", token, path)
    _save("TELEGRAM_CHAT_ID", "", path)  # المحادثة القديمة تخص بوتًا آخر
    return {"bot": bot["username"], "code": random.token_hex(8)}


def link_chat(code: str, secrets: Secrets, path: Path) -> dict:
    token = secrets.telegram_bot_token
    if not token or not re.fullmatch(r"[0-9a-f]{16}", code):
        raise SetupError("telegram_not_ready")
    for update in _call(token, "getUpdates", timeout=0, allowed_updates=["message"]):
        message = update.get("message") or {}
        chat = message.get("chat") or {}
        if message.get("text") == f"/start {code}" and chat.get("type") == "private":
            _call(token, "sendMessage", chat_id=chat["id"], text=WELCOME)
            _save("TELEGRAM_CHAT_ID", str(chat["id"]), path)
            return {"linked": True}
    raise SetupError("telegram_start_missing")


def send_test(secrets: Secrets) -> dict:
    if not secrets.telegram_bot_token or not secrets.telegram_chat_id:
        raise SetupError("telegram_not_ready")
    _call(secrets.telegram_bot_token, "sendMessage", chat_id=secrets.telegram_chat_id, text=TEST)
    return {"sent": True}


def send_daily(data: dict, secrets: Secrets, store: LeadStore) -> dict:
    """ملخص كتبته اللوحة، ثم الطلبات التي تنتظر ردًا ولم تصل كرسالة بأزرار من قبل."""
    if not secrets.telegram_bot_token or not secrets.telegram_chat_id:
        raise SetupError("telegram_not_ready")
    if text := str(data.get("text", ""))[:MAX_TEXT]:
        _call(secrets.telegram_bot_token, "sendMessage", chat_id=secrets.telegram_chat_id, text=text,
              link_preview_options={"is_disabled": True})
    found = [store.get(str(lead_id)) for lead_id in data.get("leads") or [] if not store.has_card(str(lead_id))]
    return {"sent": True, "cards": send_digest([one[0] for one in found if one], secrets, store)}


def asks_left(store: LeadStore, sender: dict, now: datetime) -> int:
    """كم سؤالًا يخرج اليوم من الحساب الشخصي. لا شيء ما دام تيليجرام يمنع مراسلة الغرباء."""
    if store.stopped_since(now - timedelta(days=sender["rest_days"])):
        return 0
    midnight = now.astimezone(SAUDI).replace(hour=0, minute=0, second=0, microsecond=0)
    return max(0, sender["per_day"] - store.sent_since(midnight)[0] - store.waiting_asks())


def send_asks(data: dict, secrets: Secrets, store: LeadStore, sender: dict) -> dict:
    """سؤال السعر لمعلني اليوم. معلن تيليجرام يصله من الحساب الشخصي وحده، وغيره رسالة جاهزة في الجروب.

    ما زاد على حد اليوم في تيليجرام يبقى جديدًا، ودوره في يوم آخر."""
    if not secrets.telegram_bot_token or not secrets.telegram_chat_id:
        raise SetupError("telegram_not_ready")
    sent, left = 0, asks_left(store, sender, datetime.now(timezone.utc))
    for ask in data.get("asks") or []:
        provider = store.provider(str(ask.get("id")))
        if provider and provider["status"] == "new" and ask.get("task") in tuple(TASKS):
            by_account = can_send(provider["platform"], provider["url"])
            if by_account and left <= 0:
                continue
            sent += _show(provider["id"], secrets, store, task=ask["task"])
            if by_account and store.queue_send(f"{PROVIDER}{provider['id']}", ask_message(ask["task"]), DAILY,
                                               provider["url"], ask["task"]):
                left -= 1
    return {"sent": True, "cards": sent}


def add_note(data: dict, secrets: Secrets, store: LeadStore) -> dict:
    """خبر بعمل تم (done)، أو طلب ينتظر المستخدم (need). يصل إلى الجروب ويدخل في تقرير الصبح."""
    kind, text = data.get("kind"), str(data.get("text") or "").strip()[:MAX_TEXT]
    if kind not in NOTES or not text:
        raise SetupError("invalid_note")
    note_id = store.log_work(kind, text)
    return {"sent": tell_team(f"{NOTES[kind]} {text}", secrets), "id": note_id}


def _show(provider_id: str, secrets: Secrets, store: LeadStore, **options) -> bool:
    try:
        return show(provider_id, secrets, store, **options)
    except RequestFailed as exc:
        raise SetupError("telegram_token_invalid" if exc.status in (401, 404) else "telegram_unreachable") from exc


def send_talk(data: dict, secrets: Secrets, store: LeadStore) -> dict:
    """تغيّر شيء مع معلن من اللوحة: يُحفظ رده إن لُصق هناك، ثم تظهر المحادثة في الجروب."""
    provider_id = str(data.get("id", ""))
    if answer := str(data.get("answer") or "").strip():
        record(provider_id, answer, str(data.get("by", "")), store)
    if not secrets.telegram_bot_token or not secrets.telegram_chat_id:
        raise SetupError("telegram_not_ready")
    return {"sent": True, "cards": int(_show(provider_id, secrets, store, fresh=data.get("fresh") is True))}


def tell_owner(data: dict, secrets: Secrets) -> dict:
    """للمالك وحده: فيها روابط دخول."""
    if not secrets.telegram_bot_token or not secrets.telegram_owner_chat_id:
        raise SetupError("telegram_not_ready")
    _call(secrets.telegram_bot_token, "sendMessage", chat_id=secrets.telegram_owner_chat_id,
          text=str(data.get("text", ""))[:MAX_TEXT], link_preview_options={"is_disabled": True})
    return {"sent": True}


def run(data: dict, secrets: Secrets, path: Path = ENV_PATH, store: LeadStore | None = None) -> dict:
    try:
        step = data.get("step")
        if step == "token":
            return save_token(str(data.get("token", "")), path)
        if step == "start":
            return link_chat(str(data.get("code", "")), secrets, path)
        if step == "daily" and store:
            return send_daily(data, secrets, store)
        if step == "asks" and store:
            return send_asks(data, secrets, store, load_config()["telegram_sender"])
        if step == "talk" and store:
            return send_talk(data, secrets, store)
        if step == "note" and store:
            return add_note(data, secrets, store)
        if step == "met" and store:
            return {"met": store.meet_need(int(data.get("id") or 0))}
        if step == "owner":
            return tell_owner(data, secrets)
        return send_test(secrets)
    except SetupError as exc:
        return {"error": str(exc)}
