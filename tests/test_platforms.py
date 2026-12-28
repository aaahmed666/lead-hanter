"""وكلاء المنصات: كل صيغة لوكيل واحد، بموعده، والتنبيه فور انتهاء كل وكيل."""
from datetime import datetime, timedelta, timezone

import pytest
from selenium.common.exceptions import InvalidSessionIdException, WebDriverException

import main
from src.collectors import COLLECTORS
from src.collectors.base import Collector
from src.collectors.search_engine import EngineBlocked, SearchEngineCollector
from src.config import Secrets
from src.coverage import due_fixed, plan_queries
from src.models import Lead
from src.platforms import agent_of, by_agent, only

X, FB = "site:x.com ابي احد", 'site:facebook.com/groups "مشروع تخرج"'
SMALL = {"search_queries": [FB, X], "search_agents": {"x": {"every_hours": 1}, "facebook": {"every_hours": 6}},
         "platform_groups": [["x.com"], ["facebook.com"]], "universities": ["جامعة أ"],
         "coverage_topics": ["نادي"], "coverage_queries_per_run": 2}


@pytest.mark.parametrize("query, agent", [
    (X, "x"), (FB, "facebook"), ("(site:t.me) نادي", "telegram"), ("site:x.com OR site:twitter.com a", "x"),
    ("(site:x.com OR site:t.me) نادي", None), ("مشروع تخرج", None)])
def test_agent_of(query, agent):
    assert agent_of(query) == agent


def test_each_agent_has_its_own_hours():
    ago = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat(timespec="seconds")
    assert due_fixed(SMALL, {X: ago, FB: ago}) == [X]


def test_one_agent_searches_its_platform_only():
    assert plan_queries(only(SMALL, "x"), {}) == [X, "(site:x.com) نادي جامعة أ"]


def test_agents_run_in_the_order_of_the_settings():
    assert by_agent(SMALL) == [("x", [X]), ("facebook", [FB])]


def test_every_real_phrase_has_an_agent(config):
    assert {agent_of(query) for query in config["search_queries"]} <= set(config["search_agents"])


def test_an_agent_alerts_before_the_next_one_starts(config, monkeypatch):
    events = []

    class Fake(Collector):
        name = "search_engine"

        def collect(self):
            query = self.config["search_queries"][0]
            events.append(f"search {query}")
            yield Lead(agent_of(query), "ابي احد يساعدني مشروع تخرج", "https://example.com/" + query, query=query)

        def close(self):
            events.append("closed")
    monkeypatch.setitem(COLLECTORS, "search_engine", Fake)
    monkeypatch.setattr(main, "drop_unavailable", lambda leads, config: leads)
    monkeypatch.setattr(main, "save_and_notify",
                        lambda leads, *_, **__: events.append(f"alert {leads[0].platform}"))
    main.run_agents({**config, **SMALL, "provider_queries": []}, Secrets())
    assert events == [f"search {X}", "alert x", f"search {FB}", "alert facebook", "closed"]


def test_agents_share_one_browser(config, monkeypatch):
    collector = SearchEngineCollector(config, Secrets())
    opened = []
    monkeypatch.setattr(collector, "_start_driver", lambda: opened.append(1) or "driver")
    monkeypatch.setattr(collector, "_search_with_fallback", lambda *_: [])
    for query in (X, FB):
        collector.config = {**config, "search_queries": [query]}
        collector.run()
    assert opened == [1]


def test_a_browser_that_died_is_opened_again_for_the_same_phrase(config, monkeypatch):
    collector = SearchEngineCollector({**config, "search_queries": [X, FB]}, Secrets())
    opened, found = [], [Lead("x", "سؤال", "https://x.com/a/status/1")]

    class Driver:
        def __init__(self):
            opened.append(self)

        def quit(self):
            raise WebDriverException("gone")

    def search(driver, engine, query):
        if driver is opened[0]:
            raise InvalidSessionIdException
        return found
    monkeypatch.setattr(collector, "_start_driver", Driver)
    monkeypatch.setattr(collector, "_search", search)
    monkeypatch.setattr("src.collectors.search_engine.time.sleep", lambda s: None)
    assert len(list(collector.collect())) == 2
    assert len(opened) == 2 and collector.query_status == {X: "ok", FB: "ok"}


def test_second_engine_is_not_asked_when_the_first_found_nothing(config, monkeypatch):
    collector = SearchEngineCollector(config, Secrets())
    asked = []
    monkeypatch.setattr(collector, "_search", lambda driver, engine, query: asked.append(engine["name"]) or [])
    monkeypatch.setattr("src.collectors.search_engine.time.sleep", lambda s: None)
    collector._search_with_fallback(None, X, [{"name": "duckduckgo"}, {"name": "other"}])
    assert asked == ["duckduckgo"]


def test_an_agent_can_keep_to_one_engine(config, monkeypatch):
    engines = [{"name": "duckduckgo"}, {"name": "other"}]
    config = {**config, "search_agents": {"x": {"every_hours": 1, "engines": ["duckduckgo"]}, "facebook": {"every_hours": 1}}}
    collector = SearchEngineCollector(config, Secrets())
    asked = []

    def refuse(driver, engine, query):
        asked.append((agent_of(query), engine["name"]))
        raise EngineBlocked
    monkeypatch.setattr(collector, "_search", refuse)
    monkeypatch.setattr("src.collectors.search_engine.time.sleep", lambda s: None)
    for query in (X, FB):
        collector._search_with_fallback(None, query, list(engines))
    assert asked == [("x", "duckduckgo"), ("facebook", "duckduckgo"), ("facebook", "other")]
