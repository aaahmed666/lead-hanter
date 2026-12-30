"""ما يقوله رابط المنشور نفسه: هويته ووقت نشره، دون فتح المنصة."""
import re
from datetime import datetime, timezone
from urllib.parse import parse_qs, urlparse

X_EPOCH_MS = 1288834974657
INSTAGRAM_EPOCH_MS = 1314220021721
_X_RE = re.compile(r"/status/(\d{15,20})")
_TIKTOK_RE = re.compile(r"/(?:video|photo)/(\d{18,20})")
_INSTAGRAM_RE = re.compile(r"/(?:p|reel|reels|tv)/([\w-]{11})(?:[/?]|$)")
_BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"


def published_at(platform: str, url: str) -> datetime | None:
    """الأرقام في روابط هذه المنصات تبدأ بوقت الإنشاء، وهو أدق من تاريخ محرك البحث."""
    if platform == "x" and (match := _X_RE.search(url)):
        ms = (int(match[1]) >> 22) + X_EPOCH_MS
    elif platform == "tiktok" and (match := _TIKTOK_RE.search(url)):
        ms = (int(match[1]) >> 32) * 1000
    elif platform == "instagram" and (match := _INSTAGRAM_RE.search(url)):
        number = 0
        for char in match[1]:
            number = number * 64 + _BASE64.index(char)
        ms = (number >> 23) + INSTAGRAM_EPOCH_MS
    else:
        return None
    return datetime.fromtimestamp(ms / 1000, timezone.utc)


def post_key(platform: str, url: str) -> str | None:
    """هوية المنشور مهما اختلف المقتطف أو شكل الرابط. None إذا كان الرابط لا يكفي."""
    if platform == "youtube":  # تعليقات كثيرة تشترك في رابط فيديو واحد، ورقم التعليق في lc
        comment = parse_qs(urlparse(url).query).get("lc")
        return f"youtube:{comment[0]}" if comment else None
    if platform == "x" and (match := _X_RE.search(url)):
        return f"x:{match[1]}"
    if platform == "instagram" and (match := _INSTAGRAM_RE.search(url)):
        return f"instagram:{match[1]}"
    path = urlparse(url).path.rstrip("/")
    if platform == "telegram":  # t.me/s/ معاينة المنشور نفسه
        path = re.sub(r"^/s(?=/)", "", path)
    return f"{platform}:{path}" if path else None
