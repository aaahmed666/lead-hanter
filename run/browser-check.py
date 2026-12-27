"""يفتح Chrome كما يفتحه البحث، ويتأكد أن المنبّه يعرف نافذته. بلا بحث ولا شبكة."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.alarm import browser_pid  # noqa: E402
from src.collectors.search_engine import SearchEngineCollector  # noqa: E402
from src.config import Secrets, load_config  # noqa: E402

collector = SearchEngineCollector(load_config(), Secrets())
driver = collector._start_driver()
try:
    driver.get("about:blank")
    pid = browser_pid(driver)
    print("Chrome", driver.capabilities["browserVersion"], "pid found:", bool(pid))
    sys.exit(0 if pid else 1)
finally:
    driver.quit()
