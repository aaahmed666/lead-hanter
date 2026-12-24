"""مطابقة العبارات العربية رغم الهمزات و"ال" التعريف والضمائر. تطابقها dashboard/src/lib/arabic.ts."""
import re
from functools import lru_cache

from .models import normalize

_PREFIX = r"[وف]?(?:لل|[بكل]?(?:ال)?)"
_SUFFIX = r"(?:ي|ك|نا|ات|ها|هم|كم)?"


@lru_cache(maxsize=None)
def pattern(phrase: str) -> re.Pattern:
    words = []
    for word in normalize(phrase).split():
        # التاء المربوطة تصبح تاء قبل الضمير: فكرة -> فكرتي
        stem = f"{re.escape(word[:-1])}(?:ه|ت)" if word.endswith("ه") else re.escape(word)
        words.append(_PREFIX + stem + _SUFFIX)
    return re.compile(r"(?<!\w)" + r"\s+".join(words) + r"(?!\w)")


def contains_any(text: str, phrases: list[str]) -> bool:
    normalized = normalize(text)
    return any(pattern(p).search(normalized) for p in phrases)


def first_match(text: str, groups: dict[str, list[str]]) -> str | None:
    """المجموعة التي تظهر إحدى عباراتها أولًا في النص؛ وعند التساوي تفوز العبارة الأطول."""
    normalized = normalize(text)
    hits = [(match.start(), -len(match[0]), name) for name, phrases in groups.items()
            for phrase in phrases if (match := pattern(phrase).search(normalized))]
    return min(hits)[2] if hits else None
