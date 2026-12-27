"""إضافة طلب بيد المستخدم أو من نموذج الموقع، وإعادة التصنيف."""
import json

import pytest

import main
from src import notifier, quick_add
from src.config import Secrets
from src.db import LeadStore

TEXT = "ابي حد يسويلي مشروع تخرج"
SITE = {"source": "site", "id": "abc", "text": "محتاجة خطة لمشروعي", "service": "thesis", "specialty": "is",
        "university": "جامعة جدة", "created_at": "2026-12-23T10:00:00+00:00", "contact": " 0551234567 "}


@pytest.fixture
def add(tmp_path, monkeypatch, config):
    monkeypatch.setattr(main, "DATA_DIR", tmp_path)
    monkeypatch.setattr(main, "DB_PATH", tmp_path / "leads.db")
    monkeypatch.setattr(main, "CSV_PATH", tmp_path / "leads.csv")
    return lambda data, secrets=Secrets(): main.add_one(json.dumps(data), config, secrets)


def rows(sql="SELECT * FROM leads"):
    store = LeadStore(main.DB_PATH, main.CSV_PATH)
    try:
        return [dict(row) for row in store.conn.execute(sql)]
    finally:
        store.close()


def test_pasted_text_is_classified_and_saved_once(add):
    first = add({"text": TEXT, "platform": "whatsapp"})
    assert first["result"] == "added"
    assert add({"text": TEXT, "platform": "whatsapp"}) == {"result": "exists", "id": first["id"]}
    [row] = rows()
    assert (row["platform"], row["service"], row["score"], row["query"]) == ("whatsapp", "project", 9, "manual")
    assert row["notified_at"]


def test_same_post_with_other_words_is_found_by_its_link(add):
    url = "https://t.me/KSUStudents/55"
    first = add({"text": TEXT, "url": url})
    assert add({"text": "نص آخر", "url": url + "?single"}) == {"result": "exists", "id": first["id"]}
    assert rows()[0]["university"] == "جامعة الملك سعود"


def test_text_without_request_words_is_still_a_request(add):
    add({"text": "مشروعي عن المكتبات وواقف عند التحليل"})
    assert rows()[0]["intent"] != "mention"


def test_personal_data_in_pasted_text_is_removed(add):
    add({"text": TEXT + " 0551234567 @student"})
    assert "055" not in rows()[0]["text"] and "student" not in rows()[0]["text"]


def test_x_link_alone_brings_the_original_text(add, monkeypatch):
    def check(lead):
        lead.text = TEXT
        return "ok"
    monkeypatch.setattr(quick_add, "check", check)
    add({"url": "https://x.com/a/status/2131502820729962721"})
    [row] = rows()
    assert row["text"] == TEXT and row["published_at"].startswith("2026-12-11")


@pytest.mark.parametrize("data, state, code", [
    ({"url": "javascript:alert(1)", "text": TEXT}, None, "bad_link"),
    ({"url": "https://t.me/a/1"}, None, "text_needed"), ({}, None, "text_needed"),
    ({"url": "https://x.com/a/status/2131502820729962721"}, "gone", "post_unavailable")])
def test_refused(add, monkeypatch, data, state, code):
    monkeypatch.setattr(quick_add, "check", lambda lead: state)
    assert add(data) == {"error": code}
    assert rows() == []


def test_site_request_keeps_the_student_choices_and_the_contact_apart(add):
    assert add(SITE) == {"result": "added", "id": "website-abc"}
    assert add(SITE)["result"] == "exists"
    [row] = rows()
    assert (row["service"], row["specialty"], row["university"], row["country"]) == ("thesis", "is", "جامعة جدة", "sa")
    assert [c["contact"] for c in rows("SELECT * FROM contacts")] == ["0551234567"]
    assert "0551234567" not in main.CSV_PATH.read_text(encoding="utf-8")


def test_unknown_choices_from_the_site_are_ignored(add):
    add({**SITE, "service": "hack", "university": "جامعة لا نعرفها"})
    assert rows()[0]["service"] == "project" and rows()[0]["university"] is None


def test_site_request_alerts_without_the_contact(add, monkeypatch):
    sent = []
    monkeypatch.setattr(notifier, "request_json", lambda *a, **k: sent.append(k["json"]["text"]) or {})
    add(SITE, Secrets(telegram_bot_token="t", telegram_chat_id="1"))
    assert len(sent) == 1 and "0551234567" not in sent[0] and "جامعة جدة" in sent[0]
    assert rows()[0]["notified_at"]


def test_reclassify_updates_labels_and_keeps_your_work(add, config):
    add({"text": TEXT})
    add(SITE)
    store = LeadStore(main.DB_PATH, main.CSV_PATH)
    store.conn.execute("UPDATE leads SET score = 0, service = NULL, status = 'agreed', note = 'مهم'")
    store.conn.commit()
    store.close()
    assert main.reclassify(config) == 2
    manual, site = rows("SELECT * FROM leads ORDER BY query")
    assert (manual["score"], manual["service"], manual["status"], manual["note"]) == (9, "project", "agreed", "مهم")
    assert site["service"] == "project"
    assert len(main.CSV_PATH.read_text(encoding="utf-8-sig").splitlines()) == 3
