"""المصادر والإرسال دون شبكة."""
import base64
from datetime import datetime, timedelta, timezone

import pytest
from selenium.common.exceptions import WebDriverException

import main
from src import http, notifier
from src.collectors import COLLECTORS, youtube
from src.collectors.base import Collector
from src.collectors.search_engine import EngineBlocked, SearchEngineCollector, resolve_url
from src.platforms import platform_of
from src.config import Secrets
from src.db import LeadStore
from src.posts import published_at
from src.http import RequestFailed
from src.models import Lead

SECRETS = Secrets("yt-key", "bot-token", "42")
QUESTION = "محتاج حد يساعدني في مشروع التخرج"


class Response:
    reason = "x"

    def __init__(self, status, body):
        self.status_code, self.body, self.ok = status, body, status < 400

    def json(self):
        return self.body


def fake_collector(leads, error=None):
    class Fake(Collector):
        name = "youtube"

        def collect(self):
            yield from leads
            if error:
                raise error
    return Fake


@pytest.fixture
def paths(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DATA_DIR", tmp_path)
    monkeypatch.setattr(main, "DB_PATH", tmp_path / "leads.db")
    monkeypatch.setattr(main, "CSV_PATH", tmp_path / "leads.csv")
    return tmp_path


def test_one_failing_source_does_not_stop_others(config, monkeypatch):
    monkeypatch.setitem(COLLECTORS, "youtube", fake_collector([Lead("youtube", QUESTION, "u")], RuntimeError("x")))
    monkeypatch.setitem(COLLECTORS, "search_engine", fake_collector([Lead("tiktok", QUESTION, "u")]))
    assert {x.platform for x in main.gather("all", config, SECRETS)} == {"youtube", "tiktok"}


def test_irrelevant_results_dropped(config, monkeypatch):
    monkeypatch.setitem(COLLECTORS, "youtube", fake_collector([Lead("youtube", "محتاج حد يساعدني ضروري؟", "u")]))
    assert main.gather("youtube", config, SECRETS) == []


def test_ads_dropped_before_saving(config, monkeypatch):
    leads = [Lead("youtube", QUESTION, "u"), Lead("youtube", "نوفر لك مشروع تخرج جاهز", "u")]
    monkeypatch.setitem(COLLECTORS, "youtube", fake_collector(leads))
    assert [x.text for x in main.gather("youtube", config, SECRETS)] == [QUESTION]
    without_list = {k: v for k, v in config.items() if k != "exclude_keywords"}
    assert len(main.gather("youtube", without_list, SECRETS)) == 2


def test_missing_key_skips_source(config):
    assert COLLECTORS["youtube"](config, Secrets()).run() == []


def test_dry_run_writes_and_sends_nothing(config, paths, monkeypatch, capsys):
    monkeypatch.setattr(main, "send_digest", lambda *a: pytest.fail("sent"))
    main.preview([Lead("youtube", QUESTION, "u", score=9)], config)
    assert QUESTION in capsys.readouterr().out
    assert list(paths.iterdir()) == []


def test_failed_send_is_retried_next_run(config, paths, monkeypatch):
    sent = []

    def down(*a, **k):
        raise RequestFailed(500, "down")
    monkeypatch.setattr(notifier, "request_json", down)
    leads = [Lead("youtube", QUESTION, "u", score=9)]
    main.save_and_notify(leads, config, SECRETS)
    monkeypatch.setattr(notifier, "request_json", lambda *a, **k: sent.append(k["json"]["text"]) or {})
    main.save_and_notify(leads, config, SECRETS)
    main.save_and_notify(leads, config, SECRETS)
    assert len(sent) == 1


def test_messages_stay_under_telegram_limit():
    text = notifier.card_text(Lead("x", "😀<" * 2000, "https://e.com/", specialty="health"))
    assert "رد مقترح" in text and len(text.encode("utf-16-le")) // 2 < 4000


def test_retry_backoff_then_success(monkeypatch):
    waits, replies = [], [Response(503, {}), Response(429, {}), Response(500, {}), Response(200, {"ok": 1})]
    monkeypatch.setattr(http.time, "sleep", waits.append)
    monkeypatch.setattr(http.requests, "request", lambda *a, **k: replies.pop(0))
    assert http.request_json("GET", "u") == {"ok": 1}
    assert waits == [1, 2, 4]


def test_errors_never_contain_token(monkeypatch):
    def boom(method, url, **k):
        raise http.requests.ConnectionError(url)
    monkeypatch.setattr(http.time, "sleep", lambda s: None)
    monkeypatch.setattr(http.requests, "request", boom)
    with pytest.raises(RequestFailed) as err:
        http.request_json("GET", "https://x/botSECRET/send")
    assert "SECRET" not in str(err.value)


def test_youtube_skips_disabled_and_old_comments(config, monkeypatch):
    now = datetime.now(timezone.utc)

    def thread(cid, age):
        published = (now - timedelta(days=age)).strftime("%Y-%m-%dT%H:%M:%SZ")
        return {"snippet": {"topLevelComment": {"id": cid, "snippet": {
            "textDisplay": QUESTION + cid, "publishedAt": published, "authorDisplayName": "@someone"}}}}

    def api(method, url, params, headers):
        if url.endswith("/search"):
            return {"items": [{"id": {"videoId": "off"}}, {"id": {"videoId": "on"}}]}
        if params["videoId"] == "off":
            raise RequestFailed(403, "commentsDisabled")
        return {"items": [thread("new", 1), thread("old", 400)]}
    monkeypatch.setattr(youtube, "request_json", api)
    leads = COLLECTORS["youtube"](config, SECRETS).run()
    assert [x.url for x in leads] == ["https://www.youtube.com/watch?v=on&lc=new"]
    assert leads[0].author_hint is None


def test_youtube_stops_on_quota(config, monkeypatch):
    calls = []

    def api(*a, **k):
        calls.append(1)
        raise RequestFailed(403, "quotaExceeded")
    monkeypatch.setattr(youtube, "request_json", api)
    assert COLLECTORS["youtube"](config, SECRETS).run() == []
    assert len(calls) == 1


def test_redirect_links_resolved():
    target = "https://www.tiktok.com/@a/video/1"
    token = base64.urlsafe_b64encode(target.encode()).decode().rstrip("=")
    assert resolve_url(f"https://www.bing.com/ck/a?p=1&u=a1{token}") == target
    assert resolve_url("https://duckduckgo.com/l/?uddg=https%3A%2F%2Fx.com%2Fa") == "https://x.com/a"


def test_only_target_platforms_accepted():
    assert platform_of("https://sa.linkedin.com/posts/1") == "linkedin"
    assert platform_of("https://netflix.com/x.com") is None
    assert platform_of("https://notx.com") is None


def test_blocked_engine_is_dropped_and_next_used(config, monkeypatch):
    collector = SearchEngineCollector(config, SECRETS)
    found = [Lead("tiktok", QUESTION, "u")]

    def search(driver, engine, query):
        if engine["name"] == "duckduckgo":
            raise EngineBlocked
        return found
    monkeypatch.setattr(collector, "_search", search)
    monkeypatch.setattr("src.collectors.search_engine.time.sleep", lambda s: None)
    engines = [*config["search_engine"]["engines"], {"name": "other"}]
    assert collector._search_with_fallback(None, "q", engines) == found
    assert [e["name"] for e in engines] == ["other"]


class CaptchaPage:
    """متصفح وهمي: تظهر CAPTCHA ثم تختفي بعد عدد من القراءات."""
    def __init__(self, engine, solved_after):
        self.engine, self.left = engine, solved_after

    def get(self, url):
        pass

    def find_elements(self, by, selector):
        self.left -= 1
        blocked = self.left > 0
        if selector == self.engine["challenge"]:
            return ["captcha"] if blocked else []
        if selector == self.engine["result"]:
            return []
        return ["anything"]


@pytest.mark.parametrize("interactive, solved_after, blocked", [
    (False, 3, True), (True, 3, False), (True, 10_000, True)])
def test_captcha_waits_for_user_only_when_interactive(config, monkeypatch, interactive, solved_after, blocked):
    called = []
    monkeypatch.setattr("src.collectors.search_engine.report_captcha", lambda *_: called.append(1))
    settings = {**config["search_engine"], "interactive": interactive, "captcha_wait_seconds": 1}
    collector = SearchEngineCollector({**config, "search_engine": settings}, SECRETS)
    engine = settings["engines"][0]
    driver = CaptchaPage(engine, solved_after)
    if blocked:
        with pytest.raises(EngineBlocked):
            collector._search(driver, engine, "q")
    else:
        assert collector._search(driver, engine, "q") == []
    assert bool(called) is interactive


def test_x_date_comes_from_post_id():
    # الوقت المعروض في المنشور نفسه: 9:34 PM · Dec 11, 2026
    date = published_at("x", "https://x.com/user/status/2131502820729962721")
    assert date.strftime("%Y-%m-%d %H:%M") == "2026-12-11 21:34"
    assert published_at("x", "https://x.com/user") is None


class Element:
    def __init__(self, text="", href=None, children=None):
        self.text, self.href, self.children = text, href, children or {}

    def get_attribute(self, name):
        return self.href if name == "href" else self.text

    def find_elements(self, by, selector):
        return self.children.get(selector, [])


def test_old_x_posts_and_profiles_skipped(config):
    collector = SearchEngineCollector(config, SECRETS)
    engine = config["search_engine"]["engines"][0]

    def lead_for(url):
        return collector._to_lead(Element(children={engine["title"]: [Element(QUESTION, url)]}), engine)

    recent_id = (int(datetime.now(timezone.utc).timestamp() * 1000) - 1288834974657) << 22
    assert lead_for(f"https://x.com/a/status/{recent_id}").published_at
    assert lead_for("https://x.com/a/status/1600815432998735872") is None
    assert lead_for("https://x.com/a") is None
    assert lead_for("https://www.tiktok.com/@a/video/1").published_at is None


def test_query_stats_recorded(config, paths, monkeypatch):
    class Fake(Collector):
        name = "youtube"

        def collect(self):
            self.query_status = {"a": "ok", "b": "blocked"}
            for text in (QUESTION, "نوفر لك مشروع تخرج جاهز", "كلام خارج الموضوع"):
                yield Lead("youtube", text, "u", query="a")
    monkeypatch.setitem(COLLECTORS, "youtube", Fake)
    runs = []
    leads = main.gather("youtube", config, SECRETS, runs)
    assert [(r.query, r.status, r.found, r.relevant, r.ads) for r in runs] == [
        ("a", "ok", 3, 1, 1), ("b", "blocked", 0, 0, 0)]
    main.save_and_notify(leads, config, Secrets(), runs)
    store = LeadStore(main.DB_PATH, main.CSV_PATH)
    assert store.conn.execute("SELECT COUNT(*) FROM query_runs").fetchone()[0] == 2
    assert store.conn.execute("SELECT query FROM leads").fetchone()[0] == "a"
    store.close()


@pytest.mark.parametrize("outcome, status", [
    ([], "ok"), (None, "failed"), (EngineBlocked(), "blocked"), (WebDriverException(), "failed")])
def test_query_status(config, monkeypatch, outcome, status):
    collector = SearchEngineCollector(config, SECRETS)

    def search(*_):
        if isinstance(outcome, Exception):
            raise outcome
        return outcome
    monkeypatch.setattr(collector, "_search", search)
    monkeypatch.setattr("src.collectors.search_engine.time.sleep", lambda s: None)
    collector._search_with_fallback(None, "q", list(config["search_engine"]["engines"]))
    assert collector.query_status == {"q": status}
