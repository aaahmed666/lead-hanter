"""قارئ الجروبات دون شبكة ودون حساب."""
import asyncio
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace as Obj

import pytest
from telethon.tl import functions

from src import telegram_reader as reader
from src.config import ROOT, Secrets
from src.db import LeadStore

GROUP = Obj(id=77, title="الدراسات العليا | جامعة القصيم", username="grp", broadcast=False)


def message(text, id=5, age_hours=0):
    return Obj(id=id, message=text, date=datetime.now(timezone.utc) - timedelta(hours=age_hours))


@pytest.mark.parametrize("text, alert", [
    ("ابي حد يسويلي مشروع تخرج وبشغل مضمون", True),
    ("احد يعرف محلل احصائي ثقة؟", True),
    ("ابي احد يسوي لي بحث", True),
    ("احد يعرف مبرمج يساعدني في مشروع التخرج", True),
    ("السلام عليكم احتاج مشاركين لتعبئة استبيان بحث", False),
])
def test_requests_are_kept_and_strong_ones_alert(config, text, alert):
    lead = reader.to_lead(GROUP, message(text), config)
    assert lead.url == "https://t.me/grp/5"
    assert (lead.university, lead.country) == ("جامعة القصيم", "sa")
    assert reader.deserves_alert(lead, config) is alert


@pytest.mark.parametrize("text", [
    "", "متى تنزل درجات مادة البحث؟", "خلصت مشروع التخرج الحمدلله", "صباح الخير",
    "نقدم لكم مشاريع تخرج وبحوث لجميع التخصصات", "ابي احد يسوي بحث " + "كلام " * 200,
])
def test_other_talk_is_not_kept(config, text):
    assert reader.to_lead(GROUP, message(text), config) is None


def test_no_contact_details_are_kept(config):
    lead = reader.to_lead(GROUP, message("ابي احد يسوي لي بحث، راسلوني @someone او 0551234567"), config)
    assert "someone" not in lead.text and "0551234567" not in lead.text and lead.author_hint is None


@pytest.mark.parametrize("chat, expected", [
    (GROUP, True),
    (Obj(id=1, title="قناة جامعة القصيم", broadcast=True), False),
    (Obj(id=2, title="طلبات آخر نسخة", broadcast=False), False),
    (Obj(id=3, first_name="طلاب جامعة"), False),  # محادثة خاصة: لا عنوان لها
])
def test_only_student_groups_are_read(config, chat, expected):
    assert reader.is_student_group(chat, config["telegram_reader"]) is expected


def test_private_group_link():
    assert reader.message_url(Obj(id=77, username=None), 5) == "https://t.me/c/77/5"


@pytest.mark.parametrize("request_", [
    functions.messages.SendMessageRequest("me", "x"), functions.channels.JoinChannelRequest("x"),
    functions.messages.ReadHistoryRequest("x", 0), [functions.messages.SendMessageRequest("me", "x")],
])
def test_client_refuses_anything_but_reading_and_the_joiner(request_):
    async def call():
        client = reader.ReadOnlyClient(None, 1, "hash")
        await client(request_)
    with pytest.raises(PermissionError):
        asyncio.run(call())


class FakeClient:
    def __init__(self, dialogs):
        self.dialogs, self.read = dialogs, []

    async def iter_dialogs(self):
        for chat, _ in self.dialogs:
            yield Obj(entity=chat)

    async def iter_messages(self, entity, limit):
        self.read.append(entity.id)
        for one in dict((chat.id, messages) for chat, messages in self.dialogs)[entity.id][:limit]:
            yield one


def test_catch_up_reads_recent_messages_once(config, tmp_path, monkeypatch):
    sent = []
    monkeypatch.setattr(reader, "send_digest", lambda leads, *_: sent.extend(leads))
    db, csv = tmp_path / "leads.db", tmp_path / "leads.csv"
    friends = Obj(id=9, title="الشلة", broadcast=False)
    client = FakeClient([(friends, [message("ابي احد يسوي لي بحث")]),
                         (GROUP, [message("ابي احد يسوي لي بحث"), message("ابي احد يحلل لي استبيان", 4, 100)])])

    async def run():
        for _ in range(2):
            await reader.Reader(client, config, Secrets(), db, csv).catch_up()
    asyncio.run(run())
    store = LeadStore(db, csv)
    assert [lead.url for lead in store.all_leads()] == ["https://t.me/grp/5"]
    store.close()
    assert len(sent) == 1 and 9 not in client.read


def test_a_broken_message_does_not_stop_the_reader(config, tmp_path):
    async def broken():
        raise RuntimeError
    event = Obj(is_group=True, get_chat=broken)
    asyncio.run(reader.Reader(None, config, Secrets(), tmp_path / "a", tmp_path / "b").on_message(event))


def test_listening_without_login_says_so(config, tmp_path, monkeypatch):
    monkeypatch.setattr(reader, "LOCK", tmp_path / "lock")
    assert reader.listen(config, Secrets(), tmp_path / "a", tmp_path / "b") == 2


@pytest.mark.parametrize("typed, phone", [
    ("1000000000", "+201000000000"), ("0100 000 0000", "+201000000000"), ("201000000000", "+201000000000"),
    ("+20 100 000 0000", "+201000000000"), ("0500000000", "+966500000000"), ("00966500000000", "+966500000000"),
    ("+14155550100", "+14155550100"), ("12345", ""), ("", "")])
def test_local_phone_gets_its_country_code(typed, phone):
    assert reader.international(typed) == phone


def test_reader_stops_when_the_dashboard_closes_its_end():
    script = ("import threading; from src import single as r; done = threading.Event(); "
              "r.when_dashboard_stops(done.set); print('up', flush=True); print(done.wait(10))")
    child = subprocess.Popen([sys.executable, "-c", script], cwd=ROOT, text=True,
                             stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    assert child.stdout.readline().strip() == "up"
    assert child.communicate("")[0].strip() == "True"


def test_company_login_has_its_own_session(tmp_path, monkeypatch):
    new, kept = tmp_path / "new", tmp_path / "company"
    monkeypatch.setattr(reader, "NEW_SESSION", new)
    monkeypatch.setattr(reader, "COMPANY_SESSION", kept)
    monkeypatch.setattr(reader, "LOCK", tmp_path / "lock")
    asked = []

    async def fake(session, api_id, api_hash):
        asked.append(session)
        session.with_suffix(".session").write_text("s")
        return "آخر نسخة"
    monkeypatch.setattr(reader, "_login", fake)
    secrets = Secrets(telegram_api_id="1", telegram_api_hash="h")
    assert reader.login(secrets, tmp_path / ".env", company=True) == 0
    assert asked == [new] and kept.with_suffix(".session").exists()
