"""إعلانات من يقدمون الخدمة: تظهر مع نتائج البحث نفسها، وتُحفظ لسؤال أصحابها عن السعر.

الأداة لا تراسل أحدًا: لوحة التحكم تجهّز الرسالة والمستخدم يرسلها.
"""
import hashlib
from urllib.parse import urlparse

from .classify import country_of
from .matching import contains_any
from .models import Lead, account_of, normalize
from .posts import post_key
from .scoring import is_club, is_excluded, is_request

MAX_AD = 1500  # الأطول قوائم بوتات الجروبات وقوانينها


def provider_id(ad: Lead) -> str:
    """بصمة الحساب إن ظهر في الرابط، وإلا المنشور: المعلن يكرر إعلانه."""
    # معرّفات المعلنين المحفوظة بُنيت هكذا، وتغييرها يعيد سؤال من سألناه أو اعتذر. لذلك لا تتبع معرّف الطلب
    owner = account_of(ad.platform, ad.url)
    if not owner and ad.platform == "x":
        owner = post_key(ad.platform, ad.url)
    if not owner and ad.platform != "youtube":  # تعليقات كثيرة تشترك في رابط فيديو واحد
        path = urlparse(ad.url).path.rstrip("/")
        owner = f"{ad.platform}:{path}" if path else None
    owner = owner or f"{ad.platform}-{hashlib.sha256(normalize(ad.text).encode()).hexdigest()[:24]}"
    return f"{ad.platform}-{hashlib.sha256(owner.encode()).hexdigest()[:24]}"


def is_offer(text: str, config: dict) -> bool:
    words = [*(config.get("exclude_keywords") or []), *(config.get("provider_keywords") or [])]
    if country_of(text, None, config) not in (None, "sa") or contains_any(text, config.get("provider_skip") or []):
        return False  # أسعار بلد آخر لا تقارن
    return is_excluded(text, words) and not is_request(text, config["requests"]) and not is_club(text, config)


def offers_in(leads: list[Lead], config: dict) -> list[tuple[str, Lead]]:
    """ما يخص مهامنا فقط: إعلان عن دورة أو سكن لا يفيد في السعر."""
    topics = [*config["keywords"], *(config.get("provider_topics") or [])]
    return [(provider_id(lead), lead) for lead in leads
            if lead.url and len(lead.text) <= MAX_AD and is_offer(lead.text, config) and contains_any(lead.text, topics)]
