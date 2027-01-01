import csv
import sqlite3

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


ASK = "ابي احد يسوي لي مشروع تخرج"


def in_group(group, author, text=ASK):
    return Lead("telegram", text, f"https://t.me/{group}/1", author=author)


def test_two_students_with_the_same_words_are_two_leads(store):
    assert len(store.save_new([in_group("ksu", "1"), in_group("uqu", "2")])) == 2


def test_one_student_in_two_groups_is_one_lead(store):
    assert len(store.save_new([in_group("ksu", "1"), in_group("uqu", "1")])) == 1


def test_the_writer_is_not_saved(store):
    store.save_new([in_group("ksu", "987654321")])
    row = store.conn.execute("SELECT * FROM leads").fetchone()
    assert not any("987654321" in str(value) for value in tuple(row))


def test_posts_saved_before_the_writer_counted_are_not_saved_again(store):
    old = Lead("youtube", ASK, "https://www.youtube.com/watch?v=1&lc=Ug1")
    old.id = "youtube-old"
    store.save_new([old])
    assert store.save_new([Lead("youtube", ASK, "https://www.youtube.com/watch?v=1&lc=Ug1", author="UC1")]) == []


def test_a_request_pasted_without_a_link_is_known_by_its_text(store):
    saved = in_group("ksu", "1")
    store.save_new([saved])
    assert store.find(Lead("telegram", ASK, "")) == saved.id
    assert store.find(in_group("uqu", "2")) is None


def stages(store, lead_id):
    return [row["stage"] for row in store.conn.execute(
        "SELECT stage FROM lead_stages WHERE lead_id = ? ORDER BY step", (lead_id,))]


def test_what_was_reached_stays_after_a_refusal_and_a_wrong_press_is_undone(store):
    one = lead()
    store.save_new([one])
    store.decide(one.id, status="replied", stage_at="2026-12-01T10:00:00+00:00")
    store.decide(one.id, status="agreed", stage_at="2026-12-02T10:00:00+00:00")
    store.decide(one.id, status="ignored", stage_at=None)
    assert stages(store, one.id) == ["replied", "agreed"]
    store.decide(one.id, status="replied", stage_at="2026-12-03T10:00:00+00:00")
    assert stages(store, one.id) == ["replied"]
    store.decide(one.id, status="new", stage_at=None)
    assert stages(store, one.id) == []


def test_stages_from_before_the_history_are_kept(tmp_path):
    store = LeadStore(tmp_path / "a.db", tmp_path / "a.csv")
    one = lead()
    store.save_new([one])
    store.conn.execute("DROP TRIGGER log_stage")
    store.decide(one.id, status="interested", stage_at="2026-12-01T10:00:00+00:00")
    store.close()
    store = LeadStore(tmp_path / "a.db", tmp_path / "a.csv")
    assert stages(store, one.id) == ["interested"]
    store.close()


def test_new_database_is_never_seen_half_made(tmp_path, monkeypatch):
    """اللوحة تقرأ القاعدة أثناء أول تشغيل: لا ترى جدول leads قبل أن تكتمل أعمدته."""
    path, seen = tmp_path / "new.db", []
    add_columns = LeadStore._add_missing_columns

    def look_first(store):
        reader = sqlite3.connect(path)
        seen.append(reader.execute("SELECT name FROM sqlite_master").fetchall())
        reader.close()
        add_columns(store)

    monkeypatch.setattr(LeadStore, "_add_missing_columns", look_first)
    LeadStore(path, tmp_path / "new.csv").close()
    assert seen == [[]]
    reader = sqlite3.connect(path)
    reader.execute("SELECT query, assignee FROM leads")
    reader.close()
