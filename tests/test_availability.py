import pytest

import main
from src import availability
from src.availability import check, check_all, is_available, original_text
from src.config import Secrets
from src.db import LeadStore
from src.http import RequestFailed
from src.models import Lead

URL = "https://x.com/a/status/2112259591077814437"


def respond(monkeypatch, statuses):
    """statuses: آخر جزء من الرابط -> حالة HTTP، وغيره متاح."""
    def fake(method, url, params):
        status = statuses.get(params["url"].rsplit("/", 1)[1], 200)
        if status != 200:
            raise RequestFailed(status or None, "x")
        return {}
    monkeypatch.setattr(availability, "request_json", fake)


@pytest.mark.parametrize("status, state, available", [
    (200, "ok", True), (404, "gone", False), (403, "private", False), (500, None, True), (0, None, True)])
def test_states(monkeypatch, status, state, available):
    respond(monkeypatch, {"2112259591077814437": status})
    lead = Lead("x", "نص", URL)
    check_all([lead])
    assert (lead.availability, is_available(lead)) == (state, available)


@pytest.mark.parametrize("platform, url", [("youtube", "https://youtube.com/watch?v=1"), ("x", "https://x.com/club")])
def test_only_x_posts_are_checked(monkeypatch, platform, url):
    monkeypatch.setattr(availability, "request_json", lambda *a, **k: pytest.fail("requested"))
    assert check(Lead(platform, "نص", url)) is None


def test_network_failure_keeps_last_known_state(monkeypatch):
    respond(monkeypatch, {"2112259591077814437": 0})
    lead = Lead("x", "نص", URL, availability="gone")
    check_all([lead])
    assert lead.availability == "gone"


def test_saved_post_deleted_later_is_not_sent(config, tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DATA_DIR", tmp_path)
    monkeypatch.setattr(main, "DB_PATH", tmp_path / "a.db")
    monkeypatch.setattr(main, "CSV_PATH", tmp_path / "a.csv")
    respond(monkeypatch, {})
    lead = Lead("x", "محتاج حد في مشروع تخرج", URL, score=6)
    main.save_and_notify([lead], config, Secrets())
    store = LeadStore(main.DB_PATH, main.CSV_PATH)
    assert len(store.pending(3, 10, 30)) == 1
    respond(monkeypatch, {"2112259591077814437": 404})
    main.recheck_saved(store)
    assert store.pending(3, 10, 30) == []
    store.close()


def test_deleted_results_are_dropped(config, monkeypatch):
    respond(monkeypatch, {"2": 404})
    leads = [Lead("x", "ا", "https://x.com/a/status/1"), Lead("x", "ب", "https://x.com/a/status/2")]
    assert [lead.text for lead in main.drop_unavailable(leads, config)] == ["ا"]


def test_original_text_replaces_the_search_snippet(monkeypatch):
    html = ('<blockquote><p lang="ar" dir="rtl">ابي فكرة<br>مشروع &amp; تخرج <a href="https://x.com/hashtag/a">#حاسب</a> '
            '<a href="https://t.co/x">pic.twitter.com/x</a></p>&mdash; Name (@name)</blockquote>')
    monkeypatch.setattr(availability, "request_json", lambda *a, **k: {"html": html})
    lead = Lead("x", "Name on X: ابي فكرة Show translation", URL)
    before = lead.id
    check_all([lead])
    assert (lead.text, lead.id) == ("ابي فكرة مشروع & تخرج #حاسب", before)
    assert original_text({}) == ""
