"""إعلانات مقدمي الخدمة: تُحفظ وحدها، ولا تصل مع طلبات الطلبة."""
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace as Obj

import pytest

import main
from src import telegram_reader
from src.collectors.base import Collector
from src.config import Secrets
from src.coverage import due_providers
from src.db import LeadStore
from src.models import Lead
from src.providers import offers_in, provider_id

AD = "تحليل احصائي SPSS ونتائج جاهزة، للتواصل واتساب 0551234567"


@pytest.mark.parametrize("text, offer", [
    (AD, True), ("نقدم لكم عروض بوربوينت وتنسيق رسائل ماجستير", True),
    ("ابي احد يسوي لي تحليل احصائي", False), ("نوفر لكم سكن قريب من الجامعة", False), ("SPSS شرح الدرس الاول", False),
    (AD + " قائمة" * 400, False), (AD + " وتنضيد البحوث", False)])
def test_only_offers_of_our_tasks_are_kept(config, text, offer):
    assert bool(offers_in([Lead("x", text, "https://x.com/a/status/1")], config)) is offer


def test_an_advertiser_is_kept_once_and_without_a_number(config, tmp_path):
    ads = [Lead("x", AD, "https://x.com/shop/status/1"), Lead("x", AD + " اليوم", "https://x.com/shop/status/2"),
           Lead("facebook", AD, "https://facebook.com/groups/1/posts/2")]
    store = LeadStore(tmp_path / "a.db", tmp_path / "a.csv")
    assert store.save_providers(offers_in(ads, config)) == 2
    assert store.save_providers(offers_in(ads, config)) == 0
    rows = store.conn.execute("SELECT * FROM providers").fetchall()
    assert all("0551234567" not in row["text"] and row["status"] == "new" for row in rows)
    assert store.all_leads() == []
    store.close()
    assert "shop" not in provider_id(ads[0])


def test_provider_phrases_run_once_a_day(config):
    first, second, *_ = config["provider_queries"]
    now = datetime.now(timezone.utc)
    ran = {first: (now - timedelta(hours=2)).isoformat(), second: (now - timedelta(hours=25)).isoformat()}
    due = due_providers(config, ran)
    assert first not in due and second in due


def test_a_search_saves_ads_apart_from_requests(config, tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DATA_DIR", tmp_path)
    monkeypatch.setattr(main, "DB_PATH", tmp_path / "leads.db")
    monkeypatch.setattr(main, "CSV_PATH", tmp_path / "leads.csv")

    class Fake(Collector):
        name = "search_engine"

        def collect(self):
            for query in self.config["search_queries"]:
                self.query_status[query] = "ok"
                yield Lead("x", AD, "https://x.com/shop/status/1", query=query)
    monkeypatch.setitem(main.COLLECTORS, "search_engine", Fake)
    small = {**config, "search_queries": ["site:x.com a"], "provider_queries": ["site:x.com b"]}
    main.run_agents(small, Secrets())
    store = LeadStore(main.DB_PATH, main.CSV_PATH)
    assert store.conn.execute("SELECT COUNT(*) FROM providers").fetchone()[0] == 1
    assert store.all_leads() == []
    assert "site:x.com b" in store.last_success()
    store.close()


def test_an_ad_in_a_student_group_is_kept_as_a_provider(config, tmp_path):
    import asyncio
    group = Obj(id=77, title="جامعة القصيم", username="grp", broadcast=False)
    message = Obj(id=5, message=AD, date=datetime.now(timezone.utc))
    db, csv = tmp_path / "leads.db", tmp_path / "leads.csv"
    reader = telegram_reader.Reader(None, config, Secrets(), db, csv)
    assert asyncio.run(reader.handle(group, message)) is False
    store = LeadStore(db, csv)
    assert store.conn.execute("SELECT url FROM providers").fetchone()[0] == "https://t.me/grp/5"
    store.close()


def test_a_saved_instagram_advertiser_keeps_its_id():
    """المعرّف محفوظ في قواعد الأجهزة: لو تغيّر لعاد المعلن جديدًا وسُئل مرة ثانية."""
    from src.models import Lead
    from src.providers import provider_id
    ad = Lead("instagram", "عروض بوربوينت", "https://www.instagram.com/reel/DeFQN_iNw5v/", None)
    assert provider_id(ad) == "instagram-b31ce9b52eeb3f492dd2927d"


def test_saved_youtube_and_telegram_advertisers_keep_their_ids():
    """القيم من النسخة التي حُفظت بها، فلا يغيّرها كاتب التعليق ولا رقمه."""
    from src.models import Lead
    from src.providers import provider_id
    comment = Lead("youtube", "نص إعلان", "https://www.youtube.com/watch?v=abc&lc=Ugx1", None, author="UC1")
    preview = Lead("telegram", "نص إعلان", "https://t.me/s/grp/5", None)
    assert provider_id(comment) == "youtube-9f6d28cf34ea5820a5b13309"
    assert provider_id(preview) == "telegram-46363d6ac220e5a380ad4d0c"
