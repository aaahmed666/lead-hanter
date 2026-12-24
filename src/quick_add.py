"""إضافة طلب واحد: لصقه المستخدم في لوحة التحكم، أو كتبه الطالب في نموذج الموقع."""
from urllib.parse import urlparse

from .availability import check, is_available
from .collectors.search_engine import platform_of
from .db import LeadStore
from .models import Lead
from .posts import published_at
from .scoring import evaluate

MANUAL, SITE = "manual", "site"
MAX_TEXT = 4000
SERVICES = ("project", "survey", "respondents", "thesis", "idea")


class AddError(Exception):
    """code يصل إلى لوحة التحكم كما هو، وله ترجمة هناك."""


def _text(data: dict, key: str, limit: int = MAX_TEXT) -> str:
    value = data.get(key)
    return value.strip()[:limit] if isinstance(value, str) else ""


def manual_lead(data: dict) -> Lead:
    url, text = _text(data, "url"), _text(data, "text")
    if url:
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            raise AddError("bad_link")
    platform = (platform_of(url) if url else _text(data, "platform", 20)) or "other"
    lead = Lead(platform, text, url, query=MANUAL)
    date = published_at(platform, url)
    lead.published_at = date.isoformat(timespec="seconds") if date else None
    if not lead.text:
        # نص X وحده متاح رسميًا من الرابط؛ لا تُفتح بقية المنصات
        lead.availability = check(lead)
        if not is_available(lead):
            raise AddError("post_unavailable")
        if not lead.text:
            raise AddError("text_needed")
        lead = _with_text(lead)
    return lead


def _with_text(lead: Lead) -> Lead:
    """المعرّف يُحسب من النص، والنص وصل بعد إنشاء النتيجة."""
    return Lead(lead.platform, lead.text, lead.url, lead.published_at, query=lead.query,
                availability=lead.availability)


def site_lead(data: dict, config: dict) -> Lead:
    text, request_id = _text(data, "text"), _text(data, "id", 64)
    if not text or not request_id:
        raise AddError("text_needed")
    known = {"service": SERVICES, "specialty": config.get("specialties") or {},
             "university": config.get("universities") or []}
    details = {key: value for key, allowed in known.items() if (value := _text(data, key, 100)) in allowed}
    lead = Lead("website", text, "", published_at=_text(data, "created_at", 40) or None,
                query=SITE, country="sa", **details)
    lead.id = f"website-{request_id}"
    return lead


def add(data: dict, config: dict, store: LeadStore) -> dict:
    """النتيجة: added مع الطلب المحفوظ، أو exists إذا كان محفوظًا من قبل."""
    from_site = data.get("source") == SITE
    lead = site_lead(data, config) if from_site else manual_lead(data)
    evaluate(lead, config, is_known_request=True)
    saved = store.find(lead)
    if not saved:
        store.save_new([lead])
    contact = " ".join(_text(data, "contact", 120).split())
    if from_site and contact and not saved:
        store.save_contact(lead.id, contact)
    if not from_site and not saved:
        store.mark_notified([lead])  # المستخدم رآه قبل أن يضيفه
    return {"result": "exists" if saved else "added", "id": saved or lead.id}
