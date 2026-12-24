"""الصلة والنية ودرجة الأولوية."""
import re
from functools import lru_cache

from .classify import add_details, wants_respondents
from .matching import contains_any, pattern
from .models import Lead, account_of, normalize

def is_relevant(text: str, keywords: list[str]) -> bool:
    return contains_any(text, keywords)


@lru_cache(maxsize=None)
def _want_pattern(want: tuple[str, ...], need: tuple[str, ...]) -> re.Pattern:
    first, second = ("|".join(pattern(p).pattern for p in phrases) for phrases in (want, need))
    return re.compile(rf"(?:{first})(?:\s+\S+){{0,2}}?\s+(?:{second})")


def is_request(text: str, rules: dict[str, list[str]]) -> bool:
    """هل يطلب الكاتب مساعدة؟ ذكر مشروع التخرج أو علامة استفهام لا يكفيان."""
    if contains_any(text, rules["never"]):
        return False
    return (contains_any(text, rules["direct"])
            or bool(_want_pattern(tuple(rules["want"]), tuple(rules["need"])).search(normalize(text))))


def is_excluded(text: str, phrases: list[str]) -> bool:
    return contains_any(text, phrases)


def is_club(text: str, config: dict) -> bool:
    """منشور نادٍ أو حسابه، ما لم يكن طلبًا من طالب."""
    return (contains_any(text, config.get("club_keywords") or [])
            and not contains_any(text, config["keywords"])
            and not contains_any(text, config["scoring"]["help"]))


def classify_intent(text: str, intents: dict[str, list[str]]) -> str:
    normalized = normalize(text)
    hits = {name: sum(bool(pattern(w).search(normalized)) for w in words)
            for name, words in intents.items()}
    best = max(hits, key=hits.get, default="general")
    return best if hits.get(best) else "general"


MAX_FOR_RESPONDENTS = 4


def score_lead(lead: Lead, config: dict) -> int:
    """وضوح الطلب وجديته، لا طول النص. حداثة المنشور تحسبها لوحة التحكم وقت العرض."""
    if lead.intent in ("club", "mention"):
        return 1
    rules, text = config["scoring"], lead.text
    score = 5
    score += 2 * contains_any(text, rules["help"])
    score += 2 * (contains_any(text, rules["project"]) or lead.service == "thesis")
    score += contains_any(text, rules["urgency"])
    score += contains_any(text, rules["paid"])
    score += bool(lead.specialty)
    if wants_respondents(text, config):
        return min(MAX_FOR_RESPONDENTS, score - 4)
    return min(10, score)


def evaluate(lead: Lead, config: dict, is_known_request: bool = False) -> Lead:
    """is_known_request: أضافه المستخدم أو كتبه الطالب في النموذج، فهو طلب مهما كانت صياغته."""
    if not is_known_request and is_club(lead.text, config):
        lead.intent = "club"
        account = account_of(lead.platform, lead.url)
        if account:
            lead.id = f"{lead.platform}-club-{account}"
    elif not is_known_request and not is_request(lead.text, config["requests"]):
        lead.intent = "mention"
    else:
        lead.intent = classify_intent(lead.text, config["intents"])
    add_details(lead, config)
    lead.score = score_lead(lead, config)
    return lead
