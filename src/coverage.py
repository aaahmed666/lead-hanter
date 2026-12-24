"""توزيع البحث على الجامعات والمواضيع والمنصات بالدور بين مرات التشغيل."""
from datetime import datetime, timedelta, timezone

# مع البحث المستمر: إعادة الصيغة الثابتة قبل ساعة تعيد النتائج نفسها
FIXED_EVERY = timedelta(hours=1)


def coverage_queries(config: dict) -> list[str]:
    """كل الصيغ الممكنة، بترتيب الجامعات: كل جامعة على كل المنصات قبل التي بعدها."""
    groups = [" OR ".join(f"site:{domain}" for domain in group)
              for group in config.get("platform_groups") or []]
    return [f"({sites}) {topic} {university}"
            for university in config.get("universities") or []
            for sites in groups
            for topic in config.get("coverage_topics") or []]


def due_fixed(config: dict, last_success: dict[str, str]) -> list[str]:
    recent = (datetime.now(timezone.utc) - FIXED_EVERY).isoformat()
    return [query for query in config["search_queries"] if last_success.get(query, "") < recent]


def hourly_due(config: dict, last_success: dict[str, str]) -> bool:
    """مرة كل ساعة تقريبًا: حين يحين وقت نصف الصيغ الثابتة على الأقل، فلا تكفي صيغة تفشل دائمًا."""
    return 2 * len(due_fixed(config, last_success)) >= len(config["search_queries"])


def plan_queries(config: dict, last_success: dict[str, str]) -> list[str]:
    """صيغ هذا التشغيل: الثابتة التي مرت عليها ساعة، ثم ما لم ينجح البحث عنه بعد، ثم الأقدم.

    مكان كل صيغة ثابتة لم يحن وقتها تأخذه صيغة جامعة، فيبقى حجم التشغيل كما هو."""
    fixed = due_fixed(config, last_success)
    # sorted مستقر، فيبقى ترتيب الأهمية بين ما لم يُجرَّب
    waiting = sorted(coverage_queries(config), key=lambda query: last_success.get(query, ""))
    room = config.get("coverage_queries_per_run", 0) + len(config["search_queries"]) - len(fixed)
    return [*fixed, *waiting[:room]]
