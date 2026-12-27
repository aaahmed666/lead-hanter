"""الانضمام إلى الجروبات دون شبكة ودون حساب."""
import asyncio
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace as Obj

import pytest
from telethon.errors import FloodWaitError, InviteRequestSentError

from src import groups
from src.db import LeadStore

NOON = datetime(2026, 12, 29, 9, 0, tzinfo=timezone.utc)  # 12:00 في السعودية


def group(title="طلاب جامعة تبوك", username="tabuk", **values):
    return Obj(**{"title": title, "username": username, "megagroup": True, "left": True,
                  "participants_count": 5000, **values})


class FakeClient:
    def __init__(self, found, error=None, quiet_days=0):
        self.found, self.error, self.joined, self.searched = found, error, [], []
        self.last = NOON - timedelta(days=quiet_days)

    async def search_groups(self, words):
        self.searched.append(words)
        return self.found

    async def iter_messages(self, chat, limit):
        yield Obj(date=self.last)

    async def join_group(self, chat):
        if self.error:
            raise self.error
        self.joined.append(chat.username)


@pytest.fixture
def make(config, tmp_path, monkeypatch):
    monkeypatch.setattr(groups, "BETWEEN_SEARCHES", 0)
    return lambda client, on_joined=None: groups.Joiner(client, config, tmp_path / "a.db", tmp_path / "a.csv", on_joined)


def rows(joiner):
    return {row["username"]: row["status"] for row in
            joiner._store(lambda store: store.groups_since(NOON - timedelta(days=9)))}


@pytest.mark.parametrize("chat, suitable", [
    (group(), True),
    (group("الدراسات العليا | جامعة الملك خالد"), True),
    (group("طلاب وطالبات جامعة جازان"), True),
    (group("طلاب جامعة القاهرة"), False),
    (group("جامعة الملك سلمان الدولية طلاب"), False),
    (group("خدمات طلاب جامعة تبوك"), False),
    (group("حل واجبات جامعة تبوك"), False),
    (group("بنات جامعة تبوك"), False),
    (group("قناة جامعة تبوك", megagroup=False), False),
    (group(username=None), False),
    (group(join_request=True), False),
    (group(scam=True), False),
    (group(participants_count=20), False),
])
def test_only_open_saudi_student_groups(config, chat, suitable):
    assert (groups.why_not(chat, config) is None) is suitable


def test_joins_the_biggest_once_and_reads_it(make):
    read = []

    async def on_joined(chat):
        read.append(chat.username)
    client = FakeClient([group(username="small", participants_count=400), group(username="mine", left=False), group()])
    joiner = make(client, on_joined)
    assert asyncio.run(joiner.join_one(NOON)) and client.joined == read == ["tabuk"]
    assert asyncio.run(joiner.join_one(NOON)) and client.joined == ["tabuk", "small"]
    assert not asyncio.run(joiner.join_one(NOON))
    assert rows(joiner) == {"tabuk": "joined", "small": "joined"}


def test_a_quiet_group_is_left_and_not_checked_again(make):
    joiner = make(FakeClient([group()], quiet_days=60))
    assert not asyncio.run(joiner.join_one(NOON)) and rows(joiner) == {"tabuk": "skipped"}


def test_few_a_day_and_apart(make, config):
    joiner, settings = make(FakeClient([])), config["group_joiner"]
    gap = timedelta(minutes=settings["gap_minutes"])
    assert joiner.is_due(NOON)
    assert not joiner.is_due(NOON.replace(hour=2)) and not joiner.is_due(NOON.replace(hour=20))
    joiner._save(group(), "joined", NOON)
    assert not joiner.is_due(NOON + timedelta(minutes=5)) and joiner.is_due(NOON + gap)
    for n in range(settings["per_day"] - 1):
        joiner._save(group(username=f"g{n}"), "joined", NOON)
    assert not joiner.is_due(NOON + gap) and joiner.is_due(NOON + timedelta(days=1))


@pytest.mark.parametrize("error, status, again", [
    (FloodWaitError(None, 4000), "stopped", False), (InviteRequestSentError(None), "pending", True)])
def test_a_refusal_stops_it_for_the_day(make, error, status, again):
    joiner = make(FakeClient([group()], error))
    assert not asyncio.run(joiner.join_one(NOON))
    assert rows(joiner) == {"tabuk": status} and joiner.is_due(NOON + timedelta(hours=1)) is again
    assert joiner.is_due(NOON + timedelta(days=1))


def test_old_database_gets_the_table(tmp_path):
    store = LeadStore(tmp_path / "a.db", tmp_path / "a.csv")
    assert store.count_groups() == 0
    store.close()
