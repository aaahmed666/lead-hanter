from .base import Collector
from .search_engine import SearchEngineCollector
from .youtube import YouTubeCollector

COLLECTORS: dict[str, type[Collector]] = {
    "youtube": YouTubeCollector,
    "search_engine": SearchEngineCollector,
}
