import csv

import pytest

from src.db import LeadStore
from src.models import Lead


@pytest.fixture
def store(tmp_path):
    s = LeadStore(tmp_path / "leads.db", tmp_path / "leads.csv")
    yield s
    s.close()


def lead(text="محتاج فكرة مشروع تخرج", platform="youtube", score=5):
    return Lead(platform, text, "https://example.com", score=score)


def csv_rows(store):
    with store.csv_path.open(encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def test_second_run_adds_nothing(store):
    assert len(store.save_new([lead()])) == 1
    assert store.save_new([lead()]) == []
    assert len(csv_rows(store)) == 1
    assert store.conn.execute("SELECT COUNT(*) FROM leads").fetchone()[0] == 1


def test_duplicates_in_one_batch_and_spelling_variants(store):
    assert len(store.save_new([lead("أفكار مشروع"), lead("افكار   مشروع")])) == 1


def test_same_text_on_two_platforms_is_kept(store):
    assert len(store.save_new([lead(), lead(platform="tiktok")])) == 2


def test_csv_is_cumulative_and_formula_safe(store):
    store.save_new([lead()])
    store.save_new([lead("=HYPERLINK(1)")])
    assert [r["text"] for r in csv_rows(store)] == ["محتاج فكرة مشروع تخرج", "'=HYPERLINK(1)"]


def test_csv_failure_rolls_back(store, monkeypatch):
    def fail(_):
        raise PermissionError
    with monkeypatch.context() as m:
        m.setattr(store, "_append_csv", fail)
        with pytest.raises(PermissionError):
            store.save_new([lead()])
    assert len(store.save_new([lead()])) == 1


def test_pending_respects_score_limit_and_notified(store):
    store.save_new([lead("ا", score=2), lead("ب", score=3), lead("ج", score=9)])
    first = store.pending(3, 1, 30)
    assert [x.text for x in first] == ["ج"]
    store.mark_notified(first)
    assert [x.text for x in store.pending(3, 10, 30)] == ["ب"]


def test_old_database_gets_new_columns(tmp_path):
    import sqlite3
    old = sqlite3.connect(tmp_path / "old.db")
    old.execute("""CREATE TABLE leads (id TEXT PRIMARY KEY, platform TEXT, text TEXT, url TEXT,
        author_hint TEXT, published_at TEXT, collected_at TEXT, score INTEGER, intent TEXT,
        status TEXT DEFAULT 'new', notified_at TEXT)""")
    old.execute("INSERT INTO leads (id, platform, text, url) VALUES ('1', 'x', 'نص', 'u')")
    old.commit()
    old.close()
    for _ in range(2):
        store = LeadStore(tmp_path / "old.db", tmp_path / "old.csv")
        row = store.conn.execute("SELECT id, query, feedback, availability FROM leads").fetchone()
        assert tuple(row) == ("1", None, None, None)
        store.close()


def test_rejected_leads_are_not_sent(store):
    store.save_new([lead("ا"), lead("ب"), lead("ج")])
    store.conn.execute("UPDATE leads SET feedback = 'ad' WHERE text = 'ا'")
    store.conn.execute("UPDATE leads SET feedback = 'good' WHERE text = 'ب'")
    assert {x.text for x in store.pending(3, 10, 30)} == {"ب", "ج"}


def test_only_saudi_or_unknown_country_is_notified(tmp_path):
    from src.db import LeadStore
    from src.models import Lead

    store = LeadStore(tmp_path / "leads.db", tmp_path / "leads.csv")
    leads = []
    for country in ("sa", None, "eg", "ly", "other"):
        lead = Lead(platform="x", text=f"طلب {country}", url=f"https://x.com/a/status/{country}")
        lead.score, lead.country = 8, country
        leads.append(lead)
    store.save_new(leads)
    assert {lead.country for lead in store.pending(3, 10, 30)} == {"sa", None}
    store.close()
