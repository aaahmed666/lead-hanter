"""ربط بوت Telegram من لوحة التحكم: التحقق من التوكن، ثم معرفة محادثة المستخدم، ثم رسالة تجربة."""
import re
import secrets as random
from pathlib import Path

from dotenv import set_key

from .cards import PROVIDER, TASKS, provider_keyboard, provider_text
from .config import ROOT, Secrets
from .db import LeadStore
from .http import RequestFailed, request_json
from .notifier import send_digest

ENV_PATH = ROOT / ".env"
MAX_TEXT = 3900
MAX_ASK = 1500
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


def send_asks(data: dict, secrets: Secrets, store: LeadStore) -> dict:
    """رسائل جاهزة إلى الجروب، ليرسلها المستخدم بنفسه إلى المعلنين. لا يصل شيء إلى المعلن من هنا."""
    if not secrets.telegram_bot_token or not secrets.telegram_chat_id:
        raise SetupError("telegram_not_ready")
    sent = 0
    for ask in data.get("asks") or []:
        provider, card = store.provider(str(ask.get("id"))), f"{PROVIDER}{ask.get('id')}"
        if not provider or provider["status"] != "new" or store.has_card(card) or ask.get("task") not in tuple(TASKS):
            continue
        message = _call(secrets.telegram_bot_token, "sendMessage", chat_id=secrets.telegram_chat_id,
                        text=provider_text(provider, str(ask.get("message", ""))[:MAX_ASK]), parse_mode="HTML",
                        reply_markup=provider_keyboard(provider, ask["task"]),
                        link_preview_options={"is_disabled": True})
        store.save_card(secrets.telegram_chat_id, message["message_id"], card)
        sent += 1
    return {"sent": True, "cards": sent}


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
            return send_asks(data, secrets, store)
        if step == "owner":
            return tell_owner(data, secrets)
        return send_test(secrets)
    except SetupError as exc:
        return {"error": str(exc)}
