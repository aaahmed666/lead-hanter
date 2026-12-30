"""المنصات ووكلاؤها: كل منصة لها وكيل بصيغه وموعده."""
import re
from datetime import timedelta
from urllib.parse import urlparse

PLATFORM_DOMAINS = {
    "tiktok.com": "tiktok", "instagram.com": "instagram", "facebook.com": "facebook",
    "linkedin.com": "linkedin", "x.com": "x", "twitter.com": "x",
    "t.me": "telegram", "telegram.me": "telegram", "snapchat.com": "snapchat",
    "threads.com": "threads", "threads.net": "threads", "reddit.com": "reddit",
    "discord.com": "discord", "discord.gg": "discord", "youtube.com": "youtube",
}
SITE_RE = re.compile(r"\bsite:([^\s)]+)")
# مع البحث المستمر: إعادة الصيغة الثابتة قبل ساعة تعيد النتائج نفسها
DEFAULT_EVERY = timedelta(hours=1)


def platform_of(url: str) -> str | None:
    """None لأي نطاق خارج المنصات المطلوبة؛ المحركات تتجاهل site: أحيانًا."""
    host = (urlparse(url).hostname or "").lower()
    for domain, platform in PLATFORM_DOMAINS.items():
        if host == domain or host.endswith("." + domain):
            return platform
    return None


def agent_of(query: str) -> str | None:
    """الوكيل صاحب الصيغة، و None إذا لم تحدد منصة واحدة."""
    platforms = {platform_of(f"https://{site}") for site in SITE_RE.findall(query)}
    return platforms.pop() if len(platforms) == 1 else None


def _agent(config: dict, query: str) -> dict:
    return (config.get("search_agents") or {}).get(agent_of(query)) or {}


def allows(config: dict, query: str, engine: str) -> bool:
    """هل يستخدم وكيل هذه الصيغة هذا المحرك؟ بلا engines يستخدمها كلها."""
    return engine in (_agent(config, query).get("engines") or [engine])


def every_of(config: dict, name: str | None) -> timedelta:
    agent = (config.get("search_agents") or {}).get(name) or {}
    return timedelta(hours=agent["every_hours"]) if "every_hours" in agent else DEFAULT_EVERY


def every(config: dict, query: str) -> timedelta:
    return every_of(config, agent_of(query))


def only(config: dict, agent: str) -> dict:
    """الإعدادات نفسها بصيغ وكيل واحد فقط."""
    return {**config,
            "search_queries": [q for q in config["search_queries"] if agent_of(q) == agent],
            "platform_groups": [group for group in config.get("platform_groups") or []
                                if {platform_of(f"https://{domain}") for domain in group} == {agent}]}


def by_agent(config: dict) -> list[tuple[str | None, list[str]]]:
    """صيغ التشغيل مجمّعة لكل وكيل، بترتيب search_agents: الأهم يبحث أولًا ويرسل طلباته أولًا."""
    groups: dict[str | None, list[str]] = {agent: [] for agent in config.get("search_agents") or {}}
    for query in config["search_queries"]:
        groups.setdefault(agent_of(query), []).append(query)
    return [(agent, queries) for agent, queries in groups.items() if queries]
