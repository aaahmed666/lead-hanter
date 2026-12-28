"""نتائج محركات البحث عبر Selenium.

يقرأ صفحة نتائج المحرك فقط (عنوان، رابط، مقتطف): لا يفتح المنصات، ولا يسجل الدخول،
ولا يتجاوز CAPTCHA. في الوضع التفاعلي ينتظر المستخدم ليحلها بنفسه في نافذة ظاهرة.
"""
import base64
import binascii
import logging
import random
import time
from collections.abc import Iterator
from contextlib import suppress
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, quote_plus, urlparse

from selenium import webdriver
from selenium.common.exceptions import (
    InvalidSessionIdException, NoSuchWindowException, StaleElementReferenceException, TimeoutException,
    WebDriverException,
)
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait

from ..alarm import browser_pid, calling_user
from ..config import Secrets
from ..models import Lead, account_of
from ..notifier import report_captcha
from ..platforms import allows, platform_of
from ..posts import published_at
from ..scoring import is_club
from .base import Collector

log = logging.getLogger(__name__)

RENDER_WAIT = 6
# بعد الحل يعيد المحرك تحميل الصفحة؛ القراءة قبل أن تستقر تُضيع نتيجتك
SETTLE_SECONDS = 3


class EngineBlocked(Exception):
    pass


def resolve_url(href: str) -> str:
    """يستخرج الرابط الأصلي من روابط التحويل في Bing و DuckDuckGo."""
    parsed = urlparse(href)
    query = parse_qs(parsed.query)
    host = parsed.hostname or ""
    if host.endswith("duckduckgo.com") and "uddg" in query:
        return query["uddg"][0]
    if host.endswith("bing.com") and query.get("u", [""])[0].startswith("a1"):
        encoded = query["u"][0][2:]
        try:
            return base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)).decode()
        except (binascii.Error, UnicodeDecodeError):
            return href
    return href


class SearchEngineCollector(Collector):
    name = "search_engine"

    def __init__(self, config: dict, secrets: Secrets):
        super().__init__(config, secrets)
        # تبقى بين وكيل وآخر: متصفح واحد، وCAPTCHA تُحل مرة واحدة
        self._engines = list(self.settings["engines"])
        self._driver = None

    def close(self) -> None:
        if self._driver:
            with suppress(WebDriverException):  # قد يكون المتصفح أُغلق من قبل
                self._driver.quit()
            self._driver = None

    def collect(self) -> Iterator[Lead]:
        for query in self.config["search_queries"]:
            if not self._engines or self.out_of_time():
                break
            leads = self._search_with_fallback(self._open_driver(), query, self._engines)
            if self._driver is None:  # وقع المتصفح، مثلًا بعد نوم الجهاز: الصيغة نفسها مرة أخرى بمتصفح جديد
                leads = self._search_with_fallback(self._open_driver(), query, self._engines)
            for lead in leads:
                lead.query = query
                yield lead
        if not self._engines:
            log.warning("كل محركات البحث محجوبة الآن؛ لا نتائج إضافية من هذا المصدر")

    def _open_driver(self) -> webdriver.Chrome:
        self._driver = self._driver or self._start_driver()
        return self._driver

    def _start_driver(self) -> webdriver.Chrome:
        options = webdriver.ChromeOptions()
        options.page_load_strategy = "eager"
        options.add_argument("--lang=ar")
        if self.settings["headless"] and not self.settings.get("interactive"):
            options.add_argument("--headless=new")
        driver = webdriver.Chrome(options=options)
        driver.set_page_load_timeout(self.settings["page_timeout_seconds"])
        return driver

    def _search_with_fallback(self, driver, query: str, engines: list[dict]) -> list[Lead]:
        self.query_status[query] = "blocked"
        for engine in [e for e in engines if allows(self.config, query, e["name"])]:
            if self.out_of_time():
                break
            try:
                leads = self._search(driver, engine, query)
            except EngineBlocked:
                log.warning("%s يطلب تحقق CAPTCHA؛ تم إيقافه لهذا التشغيل", engine["name"])
                engines.remove(engine)
                continue
            except WebDriverException as exc:
                log.warning("فشل %s: %s", engine["name"], type(exc).__name__)
                self._mark_failed(query)
                if isinstance(exc, (InvalidSessionIdException, NoSuchWindowException)):
                    self.close()
                    break
                continue
            finally:
                time.sleep(random.uniform(*self.settings["delay_seconds"]))
            if leads is None:
                self._mark_failed(query)
                continue
            self.query_status[query] = "ok"
            log.info("%s: %d نتيجة مناسبة لـ %s", engine["name"], len(leads), query)
            # محرك أجاب بلا نتائج يكفي: Bing يتجاهل site: ويعيد نتائج منصة أخرى
            return leads
        return []

    def _mark_failed(self, query: str) -> None:
        if self.query_status.get(query) != "ok":
            self.query_status[query] = "failed"

    def _search(self, driver, engine: dict, query: str) -> list[Lead] | None:
        """None إذا كانت الصفحة غير مفهومة، وقائمة فارغة إذا أجاب المحرك بلا نتائج."""
        # الصيغ الثابتة تتكرر كل ساعة، ونتائج السنة كلها تعيد ما حُفظ من قبل
        fresh = query in self.settings.get("fresh_queries", ())
        url = engine.get("fresh_url", engine["url"]) if fresh else engine["url"]
        driver.get(url.format(query=quote_plus(query)))
        known = ", ".join(engine[key] for key in ("result", "no_results", "challenge"))
        try:
            WebDriverWait(driver, RENDER_WAIT).until(
                lambda d: d.find_elements(By.CSS_SELECTOR, known))
        except TimeoutException:
            log.warning("صفحة غير معروفة من %s: ربما تغيّر التصميم، راجع المحددات في config.yaml",
                        engine["name"])
            return None
        if driver.find_elements(By.CSS_SELECTOR, engine["challenge"]):
            self._wait_for_user(driver, engine)
        try:
            return self._read_results(driver, engine)
        except StaleElementReferenceException:
            # أعاد المحرك رسم الصفحة أثناء القراءة: اقرأ النسخة الجديدة مرة واحدة
            time.sleep(SETTLE_SECONDS)
            return self._read_results(driver, engine)

    def _read_results(self, driver, engine: dict) -> list[Lead]:
        leads = (self._to_lead(result, engine)
                 for result in driver.find_elements(By.CSS_SELECTOR, engine["result"]))
        return [lead for lead in leads if lead]

    def _wait_for_user(self, driver, engine: dict) -> None:
        if not self.settings.get("interactive"):
            raise EngineBlocked
        log.warning("%s يطلب CAPTCHA: حلها بنفسك في نافذة Chrome المفتوحة (مهلة %d ثانية)",
                    engine["name"], self.settings["captcha_wait_seconds"])
        started = time.monotonic()
        report_captcha(self.settings["captcha_wait_seconds"] // 60, self.secrets)
        answered = f"{engine['result']}, {engine['no_results']}"
        try:
            with calling_user(browser_pid(driver)):
                WebDriverWait(driver, self.settings["captcha_wait_seconds"]).until(
                    lambda d: not d.find_elements(By.CSS_SELECTOR, engine["challenge"])
                    and d.find_elements(By.CSS_SELECTOR, answered))
            time.sleep(SETTLE_SECONDS)
        except TimeoutException:
            raise EngineBlocked from None
        finally:
            # وقت انتظار المستخدم لا يُحسب من وقت المصدر
            self._deadline += time.monotonic() - started

    def _wanted(self, platform: str, url: str, text: str, published: datetime | None) -> bool:
        """طلب حديث، أو نادٍ: حساب النادي ومنشوراته الأقدم تبقى مفيدة."""
        if is_club(text, self.config):
            return platform != "x" or account_of("x", url) is not None
        if published is None:
            return platform != "x"  # بقية المنصات لا يظهر تاريخها دائمًا في الرابط
        return published >= datetime.now(timezone.utc) - timedelta(days=self.settings["max_age_days"])

    def _to_lead(self, result, engine: dict) -> Lead | None:
        titles = result.find_elements(By.CSS_SELECTOR, engine["title"])
        if not titles:
            return None
        url = resolve_url(titles[0].get_attribute("href") or "")
        platform = platform_of(url)
        if platform is None:
            return None
        snippets = result.find_elements(By.CSS_SELECTOR, engine["snippet"])
        # textContent لا .text: الأخيرة تعود فارغة إذا لم يكتمل عرض الصفحة
        parts = [el.get_attribute("textContent") or "" for el in (titles[0], *snippets[:1])]
        text = " ".join(parts)
        published = published_at(platform, url)
        if not self._wanted(platform, url, text, published):
            return None
        return Lead(platform=platform, text=text, url=url,
                    published_at=published.isoformat(timespec="seconds") if published else None)
