"""نموذج النتيجة، وتطبيع النص، وحذف البيانات الشخصية."""
import hashlib
import re
import unicodedata
from dataclasses import InitVar, dataclass, field
from datetime import datetime, timezone
from urllib.parse import urlparse

from .posts import post_key

URL_RE = re.compile(r"(?:https?://|www\.)\S+", re.IGNORECASE)
CONTACT_LINK_RE = re.compile(
    r"(?:https?://)?(?:wa\.me|t\.me|api\.whatsapp\.com|chat\.whatsapp\.com)/\S+", re.IGNORECASE)
EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
HANDLE_RE = re.compile(r"(?<![\w/])@[\w.]{2,}")
# 9 أرقام فأكثر، حتى لا تُحذف السنوات الدراسية مثل 2025-2026
PHONE_RE = re.compile(r"(?<!\d)\+?\d(?:[\s().-]?\d){8,14}(?!\d)")

# جوال سعودي أو مصري، أو رقم بمفتاح دولته. الرقم الجامعي لا يطابقها
MOBILE_RE = re.compile(r"(?:(?:\+|00)[1-9]\d{9,13}|9665\d{8}|201[0125]\d{8}|05\d{8}|01[0125]\d{8})")

_LETTERS = str.maketrans({"أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ى": "ي", "ة": "ه", "ـ": None})


def normalize(text: str) -> str:
    """صيغة موحدة للمقارنة فقط، وليست للعرض."""
    text = unicodedata.normalize("NFKC", text).translate(_LETTERS)
    text = "".join(c for c in text if unicodedata.category(c) not in ("Mn", "Cf"))
    return " ".join(text.lower().split())


def redact(text: str) -> str:
    text = CONTACT_LINK_RE.sub("[محذوف]", text)
    text = EMAIL_RE.sub("[محذوف]", text)
    text = PHONE_RE.sub("[محذوف]", text)
    return HANDLE_RE.sub("[محذوف]", text)


def mobile_in(text: str) -> str | None:
    """أول رقم جوال في النص، بأرقام لاتينية وبلا فواصل."""
    text = unicodedata.normalize("NFKC", text).replace("٫", ".")
    for match in PHONE_RE.finditer(text):
        plus = "+" if match[0].startswith("+") else ""
        number = plus + "".join(str(unicodedata.digit(c)) for c in match[0] if c.isdigit())
        if MOBILE_RE.fullmatch(number):
            return number
    return None


def clean(text: str) -> str:
    return " ".join(redact(text).split())


# مسارات عامة في المنصات وليست حسابات
_NOT_ACCOUNTS = {"i", "s", "p", "reel", "reels", "tv", "stories", "explore", "hashtag", "search", "tag",
                 "discover", "video", "home", "joinchat", "share", "groups", "watch"}
_ACCOUNT_RE = {
    "x": re.compile(r"^/(\w{1,15})(?:/|$)"),
    "tiktok": re.compile(r"^/@([\w.]+)"),
    "instagram": re.compile(r"^/([\w.]+)/?$"),
    "telegram": re.compile(r"^/(?:s/)?(\w{4,})(?:/|$)"),
}


def account_of(platform: str, url: str) -> str | None:
    """الحساب الناشر من الرابط نفسه؛ يُستخدم لحفظ كل نادٍ مرة واحدة."""
    pattern = _ACCOUNT_RE.get(platform)
    match = pattern.match(urlparse(url).path) if pattern else None
    name = match[1].lower() if match else None
    return None if name in _NOT_ACCOUNTS else name


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@dataclass
class QueryRun:
    """نتيجة صيغة بحث واحدة في تشغيل واحد."""
    source: str
    query: str
    status: str = "ok"              # ok | blocked | failed
    found: int = 0
    relevant: int = 0
    ads: int = 0


@dataclass
class Lead:
    platform: str
    text: str
    url: str
    published_at: str | None = None
    author_hint: str | None = None
    score: int = 0
    intent: str = "general"
    status: str = "new"
    collected_at: str = field(default_factory=utc_now)
    query: str | None = None        # صيغة البحث التي وجدت النتيجة
    availability: str | None = None  # ok | gone | private
    service: str | None = None       # project | survey | thesis | idea
    university: str | None = None
    specialty: str | None = None     # مفتاح من specialties في config.yaml
    country: str | None = None       # sa | eg | ly | other
    # رقم الكاتب أو حسابه إن عُرف. لا يُحفظ: يدخل في المعرّف فقط، فلا يضيع طالب كتب جملة كتبها غيره
    author: InitVar[str | None] = None
    id: str = field(init=False)

    def __post_init__(self, author: str | None) -> None:
        self.text = clean(self.text)
        # النص نفسه من الكاتب نفسه طلب واحد ولو كرره في عدة جروبات. وإن جُهل الكاتب فكل منشور طلب
        writer = author or account_of(self.platform, self.url) or post_key(self.platform, self.url) or ""
        digest = hashlib.sha256("\n".join(filter(None, (normalize(self.text), writer))).encode()).hexdigest()[:24]
        self.id = f"{self.platform}-{digest}"
