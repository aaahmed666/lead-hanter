"""توزيع البحث على الجامعات والمواضيع والمنصات بالدور بين مرات التشغيل."""
from datetime import datetime, timedelta, timezone

from .platforms import every, every_of


def coverage_queries(config: dict) -> list[str]:
    """كل الصيغ الممكنة، بترتيب الجامعات: كل جامعة على كل المنصات قبل التي بعدها."""
    groups = [" OR ".join(f"site:{domain}" for domain in group)
              for group in config.get("platform_groups") or []]
    return [f"({sites}) {topic} {university}"
            for university in config.get("universities") or []
            for sites in groups
            for topic in config.get("coverage_topics") or []]


def due_fixed(config: dict, last_success: dict[str, str]) -> list[str]:
    now = datetime.now(timezone.utc)
    return [query for query in config["search_queries"]
            if last_success.get(query, "") < (now - every(config, query)).isoformat()]


def due_youtube(config: dict, last_success: dict[str, str]) -> list[str]:
    """كلمات التعليقات التي حان موعدها. يوتيوب يسمح بمئة بحث في اليوم، وكل كلمة بحث."""
    since = (datetime.now(timezone.utc) - every_of(config, "youtube")).isoformat()
    return [word for word in config["keywords"] if last_success.get(word, "") < since]


def due_providers(config: dict, last_success: dict[str, str]) -> list[str]:
    """إعلانات مقدمي الخدمة لا تتغير كل ساعة: مرة في اليوم تكفي."""
    since = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    return [query for query in config.get("provider_queries") or [] if last_success.get(query, "") < since]


def hourly_due(config: dict, last_success: dict[str, str]) -> bool:
    """مرة كل ساعة تقريبًا: حين يحين وقت نصف الصيغ الثابتة على الأقل، فلا تكفي صيغة تفشل دائمًا."""
    return 2 * len(due_fixed(config, last_success)) >= len(config["search_queries"])


def plan_queries(config: dict, last_success: dict[str, str]) -> list[str]:
    """صيغ هذا التشغيل: الثابتة التي حان موعد وكيلها، ثم ما لم ينجح البحث عنه بعد، ثم الأقدم.

    ما لم يحن موعده لا يُعوَّض بغيره، فيقصر التشغيل ويصل الطلب أسرع."""
    # sorted مستقر، فيبقى ترتيب الأهمية بين ما لم يُجرَّب
    waiting = sorted(coverage_queries(config), key=lambda query: last_success.get(query, ""))
    return [*due_fixed(config, last_success), *waiting[:config.get("coverage_queries_per_run", 0)]]
