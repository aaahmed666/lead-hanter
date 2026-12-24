"""نوع الخدمة المطلوبة، والجامعة، والتخصص، والبلد. القوائم كلها في config.yaml."""
import re
from urllib.parse import urlparse

from .matching import contains_any, first_match
from .models import Lead


def _group(url: str) -> str:
    """قروب تيليجرام من رابط الرسالة."""
    parsed = urlparse(url)
    if (parsed.hostname or "").lower() not in ("t.me", "telegram.me"):
        return ""
    parts = [part for part in parsed.path.split("/") if part and part != "s"]
    return parts[0].lower() if parts else ""


def wants_respondents(text: str, config: dict) -> bool:
    """يريد من يملأ استبيانه، لا من يحلله له."""
    rules = config["services"]
    return contains_any(text, rules["respondents"]) and not contains_any(text, rules["analysis"])


def service_of(text: str, intent: str, config: dict) -> str:
    rules = config["services"]
    if wants_respondents(text, config):
        return "survey"
    if contains_any(text, rules["thesis"]):
        return "thesis"
    if contains_any(text, rules["survey"]) or contains_any(text, rules["analysis"]):
        return "survey"
    return "idea" if intent == "idea" else "project"


def university_of(text: str, url: str, config: dict) -> str | None:
    aliases = config.get("university_aliases") or {}
    names = {name: [name, *aliases.get(name, [])] for name in config.get("universities") or []}
    # الوسوم تكتب المسافة شرطة سفلية: #جامعة_ام_القرى
    found = first_match(text.replace("_", " "), names)
    groups = {key.lower(): name for key, name in (config.get("group_universities") or {}).items()}
    return found or groups.get(_group(url))


def specialty_of(text: str, config: dict) -> str | None:
    return first_match(re.sub(r"[_/]", " ", text), config.get("specialties") or {})


def country_of(text: str, university: str | None, config: dict) -> str | None:
    """sa أو other، و None إذا لم يظهر في النص ما يدل على البلد."""
    words = config.get("countries") or {}
    if university:
        return "sa"
    if contains_any(text, words.get("other") or []):
        return "other"
    return "sa" if contains_any(text, words.get("sa") or []) else None


def add_details(lead: Lead, config: dict) -> None:
    """ما اختاره الطالب بنفسه في النموذج يبقى كما هو."""
    lead.university = lead.university or university_of(lead.text, lead.url, config)
    lead.specialty = lead.specialty or specialty_of(lead.text, config)
    lead.country = lead.country or country_of(lead.text, lead.university, config)
    if lead.intent in ("club", "mention"):
        lead.service = None
    else:
        lead.service = lead.service or service_of(lead.text, lead.intent, config)
