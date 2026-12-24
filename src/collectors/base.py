import logging
import time
from abc import ABC, abstractmethod
from collections.abc import Iterator

from ..config import Secrets
from ..models import Lead

log = logging.getLogger(__name__)


class Collector(ABC):
    name: str

    def __init__(self, config: dict, secrets: Secrets):
        self.config = config
        self.secrets = secrets
        self.settings = config[self.name]
        self._deadline = float("inf")
        # حالة كل صيغة جُرّبت: ok | blocked | failed
        self.query_status: dict[str, str] = {}

    def missing_requirement(self) -> str | None:
        """سبب تخطي المصدر، أو None إذا كان جاهزًا."""
        return None

    @abstractmethod
    def collect(self) -> Iterator[Lead]:
        ...

    def out_of_time(self) -> bool:
        return time.monotonic() >= self._deadline

    def close(self) -> None:
        """يُستدعى بعد آخر run."""

    def run(self) -> list[Lead]:
        """لا يرمي استثناء أبدًا، ويحتفظ بما جُمع قبل أي فشل."""
        reason = self.missing_requirement()
        if reason:
            log.warning("تخطي %s: %s", self.name, reason)
            return []
        self.query_status = {}
        self._deadline = time.monotonic() + self.settings["time_budget_seconds"]
        leads: list[Lead] = []
        try:
            for lead in self.collect():
                leads.append(lead)
        except Exception:
            log.exception("توقف المصدر %s بعد %d نتيجة", self.name, len(leads))
        if self.out_of_time():
            log.warning("انتهى الوقت المخصص لمصدر %s", self.name)
        return leads
