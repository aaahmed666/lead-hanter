"""توزيع البحث على الجامعات والمواضيع والمنصات بالدور بين مرات التشغيل."""


def coverage_queries(config: dict) -> list[str]:
    """كل الصيغ الممكنة، بترتيب الجامعات: كل جامعة على كل المنصات قبل التي بعدها."""
    groups = [" OR ".join(f"site:{domain}" for domain in group)
              for group in config.get("platform_groups") or []]
    return [f"({sites}) {topic} {university}"
            for university in config.get("universities") or []
            for sites in groups
            for topic in config.get("coverage_topics") or []]


def plan_queries(config: dict, last_success: dict[str, str]) -> list[str]:
    """صيغ هذا التشغيل: الثابتة، ثم ما لم ينجح البحث عنه بعد، ثم الأقدم."""
    # sorted مستقر، فيبقى ترتيب الأهمية بين ما لم يُجرَّب
    waiting = sorted(coverage_queries(config), key=lambda query: last_success.get(query, ""))
    return [*config["search_queries"], *waiting[:config.get("coverage_queries_per_run", 0)]]
