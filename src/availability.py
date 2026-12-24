"""هل المنشور ما زال متاحًا؟ محركات البحث تعرض منشورات حُذفت أو صارت حساباتها خاصة.

يستخدم oEmbed، خدمة X الرسمية للتضمين، دون تسجيل دخول أو تصفح. لا بديل موثوق لبقية المنصات.
"""
import html
import re
from concurrent.futures import ThreadPoolExecutor

from .http import RequestFailed, request_json
from .models import Lead, clean

OEMBED = "https://publish.x.com/oembed"
WORKERS = 4
_TEXT_RE = re.compile(r"<p[^>]*>(.*?)</p>", re.DOTALL)
_ATTACHMENT_RE = re.compile(r"<a [^>]*>(?:pic\.twitter\.com/|https?://t\.co/)[^<]*</a>")
UNAVAILABLE = {404: "gone", 403: "private"}


def original_text(post: dict) -> str:
    """نص المنشور كما كتبه صاحبه، بدل مقتطف محرك البحث المختصر أو المترجم."""
    match = _TEXT_RE.search(post.get("html") or "")
    if not match:
        return ""
    text = _ATTACHMENT_RE.sub(" ", match[1]).replace("<br>", " ")
    return clean(html.unescape(re.sub(r"<[^>]+>", "", text)))


def check(lead: Lead) -> str | None:
    """ok أو gone أو private، و None إذا تعذر التأكد (فلا يُستبعد المنشور)."""
    if lead.platform != "x" or "/status/" not in lead.url:
        return None
    try:
        post = request_json("GET", OEMBED, params={"url": lead.url, "omit_script": "1"})
        lead.text = original_text(post) or lead.text
        return "ok"
    except RequestFailed as exc:
        return UNAVAILABLE.get(exc.status)


def check_all(leads: list[Lead]) -> None:
    with ThreadPoolExecutor(WORKERS) as pool:
        for lead, state in zip(leads, pool.map(check, leads)):
            lead.availability = state or lead.availability


def is_available(lead: Lead) -> bool:
    return lead.availability not in UNAVAILABLE.values()
