from datetime import datetime, timedelta, timezone

import pytest

import main
from main import engines_refused
from src.collectors import COLLECTORS
from src.collectors.base import Collector
from src.collectors.search_engine import SearchEngineCollector
from src.config import Secrets
from src.coverage import coverage_queries, due_youtube, hourly_due, plan_queries
from src.db import LeadStore
from src.models import Lead, QueryRun, account_of
from src.platforms import platform_of
from src.scoring import evaluate, is_club

SMALL = {"search_queries": ["fixed"], "platform_groups": [["x.com", "t.me"], ["reddit.com"]],
         "universities": ["جامعة أ", "جامعة ب"], "coverage_topics": ["نادي"], "coverage_queries_per_run": 2}
CLUB = "نادي الهندسة - نادٍ طلابي بجامعة الملك سعود"


def test_rotation_starts_with_untried_then_oldest():
    x_a, reddit_a = "(site:x.com OR site:t.me) نادي جامعة أ", "(site:reddit.com) نادي جامعة أ"
    x_b, reddit_b = x_a.replace("أ", "ب"), reddit_a.replace("أ", "ب")
    assert plan_queries(SMALL, {}) == ["fixed", x_a, reddit_a]  # كل المنصات لجامعة قبل التالية
    done = {x_a: "2026-01-02", reddit_a: "2026-01-01"}
    assert plan_queries(SMALL, done)[1:] == [x_b, reddit_b]
    done |= {x_b: "2026-01-03", reddit_b: "2026-01-03"}
    assert plan_queries(SMALL, done)[1:] == [reddit_a, x_a]


def test_fixed_phrase_waits_an_hour():
    def ago(minutes):
        return (datetime.now(timezone.utc) - timedelta(minutes=minutes)).isoformat(timespec="seconds")
    assert plan_queries(SMALL, {"fixed": ago(61)}) == plan_queries(SMALL, {})
    assert plan_queries(SMALL, {"fixed": ago(50)}) == coverage_queries(SMALL)[:2]
    three = {"search_queries": ["a", "b", "c"]}
    assert hourly_due(three, {"a": ago(5)})
    assert not hourly_due(three, {"a": ago(5), "b": ago(5)})


def test_a_run_no_engine_answered_is_a_failure():
    def runs(*statuses):
        return [QueryRun("youtube", "k", "ok"), *(QueryRun("search_engine", "a", s) for s in statuses)]
    assert engines_refused(runs("blocked", "failed"))
    assert not engines_refused(runs("ok", "blocked"))
    assert not engines_refused(runs())


def test_coverage_is_optional():
    assert plan_queries({"search_queries": ["fixed"]}, {}) == ["fixed"]


def test_real_config_covers_every_university_and_known_platforms(config):
    queries = coverage_queries(config)
    assert len(config["universities"]) == len(set(config["universities"])) == 69
    assert len(queries) == len(set(queries)) == 69 * 3 * 4
    assert all(platform_of(f"https://{d}/a") for group in config["platform_groups"] for d in group)


def test_blocked_runs_are_tried_again(tmp_path):
    store = LeadStore(tmp_path / "a.db", tmp_path / "a.csv")
    store.save_runs([QueryRun("s", "a", "ok"), QueryRun("s", "b", "blocked"), QueryRun("s", "c", "failed")])
    assert set(store.last_success()) == {"a"}
    store.close()


@pytest.mark.parametrize("text, club", [
    (CLUB, True), ("يعلن #نادي_طلبة_الدراسات_العليا عن زيارة".replace("_", " "), True),
    ("نادي طلابي يعرض مشاريع، ابي فكرة مشروع تخرج", False), ("محتاج احد يدلني على نادي طلابي", False),
    ("نادي الهلال يفوز", False)])
def test_is_club(config, text, club):
    assert is_club(text, config) is club


@pytest.mark.parametrize("platform, url, account", [
    ("x", "https://x.com/KSU_Club/status/2121842124341800969", "ksu_club"), ("x", "https://x.com/i/status/1", None),
    ("x", "https://x.com/hashtag/abc", None), ("tiktok", "https://www.tiktok.com/@a.b/video/1", "a.b"),
    ("tiktok", "https://www.tiktok.com/tag/a", None), ("instagram", "https://www.instagram.com/club/", "club"),
    ("instagram", "https://www.instagram.com/p/DUa/", None), ("telegram", "https://t.me/s/ksuclub", "ksuclub"),
    ("facebook", "https://facebook.com/a", None)])
def test_account_of(platform, url, account):
    assert account_of(platform, url) == account


def test_each_club_account_is_saved_once(config, monkeypatch):
    class Fake(Collector):
        name = "youtube"

        def collect(self):
            yield Lead("x", CLUB, "https://x.com/ksu_club")
            yield Lead("x", CLUB + " نقدم لكم فعالية", "https://x.com/ksu_club/status/2121842124341800969")
            yield Lead("x", CLUB + " اخر", "https://x.com/other_club")
    monkeypatch.setitem(COLLECTORS, "youtube", Fake)
    leads = main.gather("youtube", config, Secrets())
    assert [(x.id, x.intent) for x in leads] == [("x-club-ksu_club", "club"), ("x-club-other_club", "club")]


def test_club_profiles_and_old_posts_kept_on_x(config):
    collector = SearchEngineCollector(config, Secrets())
    assert collector._wanted("x", "https://x.com/ksu_club", CLUB, None)
    assert not collector._wanted("x", "https://x.com/hashtag/club", CLUB, None)
    assert not collector._wanted("x", "https://x.com/someone", "مشروع تخرج", None)


def test_club_is_not_alerted(config):
    assert evaluate(Lead("x", CLUB, "https://x.com/a_club"), config).score < config["min_score"]


def test_fixed_phrases_look_at_the_last_month_only(config):
    collector = SearchEngineCollector(config, Secrets())
    collector.settings["fresh_queries"] = ["fixed"]
    opened = []

    class Stop(Exception):
        pass

    class Driver:
        def get(self, url):
            opened.append(url)
            raise Stop

    for query in ("fixed", "university"):
        with pytest.raises(Stop):
            collector._search(Driver(), config["search_engine"]["engines"][0], query)
    assert ["df=m" in url for url in opened] == [True, False]


def test_youtube_words_wait_for_their_own_hours(config):
    def ago(hours):
        return (datetime.now(timezone.utc) - timedelta(hours=hours)).isoformat(timespec="seconds")
    first, *rest = config["keywords"]
    assert config["search_agents"]["youtube"]["every_hours"] == 6
    assert due_youtube(config, {}) == config["keywords"]
    assert due_youtube(config, {word: ago(5) for word in config["keywords"]}) == []
    assert due_youtube(config, {first: ago(7), **{word: ago(1) for word in rest}}) == [first]


def test_youtube_searches_only_the_words_that_are_due(config, monkeypatch):
    collector = COLLECTORS["youtube"]({**config, "youtube_keywords": ["كلمة"]}, Secrets(youtube_api_key="k"))
    asked = []
    monkeypatch.setattr(collector, "_search", lambda word: asked.append(word) or [])
    assert collector.run() == [] and asked == ["كلمة"]
