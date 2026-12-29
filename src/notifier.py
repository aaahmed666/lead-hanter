"""الإرسال إلى محادثة المستخدم وفريقه عبر Telegram Bot. لا يُرسل شيء إلى طالب."""
import logging

from .cards import card_text, keyboard
from .config import Secrets
from .db import LeadStore
from .http import TIMEOUT, RequestFailed, request_json
from .models import Lead

log = logging.getLogger(__name__)


def send_text(text: str, secrets: Secrets, chat_id: str = "", **options) -> dict:
    """يعيد الرسالة المرسلة. يرمي RequestFailed."""
    return call("sendMessage", secrets, chat_id=chat_id or secrets.telegram_chat_id, text=text,
                link_preview_options={"is_disabled": True}, **options)


def call(method: str, secrets: Secrets, wait: float = 0, **params):
    """طلب واحد إلى Telegram Bot API. يرمي RequestFailed."""
    extra = {"timeout": wait + TIMEOUT} if wait else {}
    return request_json("POST", f"https://api.telegram.org/bot{secrets.telegram_bot_token}/{method}",
                        json=params, **extra).get("result")


def send_card(lead: Lead, secrets: Secrets, store: LeadStore) -> None:
    message = send_text(card_text(lead), secrets, parse_mode="HTML", reply_markup=keyboard(lead))
    if message:
        store.save_card(secrets.telegram_chat_id, message["message_id"], lead.id)


def tell_team(text: str, secrets: Secrets) -> bool:
    """خبر بما أُنجز. فشله لا يوقف العمل."""
    if not secrets.telegram_bot_token or not secrets.telegram_chat_id:
        return False
    try:
        send_text(text, secrets)
        return True
    except RequestFailed as exc:
        log.warning("telegram: لم يصل الخبر إلى الجروب: %s", exc)
        return False


def report_captcha(minutes: int, secrets: Secrets) -> None:
    """يستدعي المستخدم إذا كان بعيدًا عن الجهاز. فشل الرسالة لا يوقف الانتظار."""
    if not secrets.telegram_bot_token or not secrets.telegram_chat_id:
        return
    try:
        send_text(f"البحث واقف على CAPTCHA. افتح جهاز البحث وحلها خلال {minutes} دقائق، "
                  "وإلا يعيد المحاولة في موعده القادم.", secrets, secrets.telegram_owner_chat_id)
    except RequestFailed as exc:
        log.warning("لم تصل رسالة CAPTCHA: %s", exc)


def send_digest(leads: list[Lead], secrets: Secrets, store: LeadStore) -> int:
    """كل طلب في رسالة وحده، بأزرار القرار."""
    if not secrets.telegram_bot_token or not secrets.telegram_chat_id:
        log.warning("Telegram غير مُعد، لم يُرسل شيء (النتائج محفوظة وستُرسل لاحقًا)")
        return 0
    sent = 0
    for lead in leads:
        try:
            send_card(lead, secrets, store)
        except RequestFailed as exc:
            log.error("فشل الإرسال إلى Telegram: %s", exc)
            break
        store.mark_notified([lead])
        sent += 1
    return sent
