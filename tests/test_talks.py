"""متابعة من رد علينا: الجاهز تلقائي، والسعر والأسئلة للفريق. دون شبكة."""
import asyncio
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace as Obj

import pytest

from src import telegram_reader
from src.cards import followup_texts
from src.models import mobile_in
from src.talks import MANUAL, NO_TEXT, OPEN, STOPPED, WAITING, Talks, decide
from tests.test_outbox import GROUP, OWNER, SECRETS, FakeClient, bot, calls, lead, press, send  # noqa: F401


@pytest.mark.parametrize("text, expected", [
    ("السلام عليكم", (OPEN, "intake")), ("ايه مهتمة", (OPEN, "intake")), ("وش خدماتكم؟", (OPEN, "services")),
    ("تخصصي نظم معلومات والتسليم بعد اسبوعين واقف عند قاعدة البيانات", (OPEN, "ack")),
    ("كم السعر؟", (OPEN, "price")), ("وش خدماتكم وبكم؟", (OPEN, "price")), ("السلام عليكم، كم تاخذون", (OPEN, "price")),
    ("كم السعر بعد الخصم", (WAITING, "")), ("فيه خصم على السعر؟", (WAITING, "")), ("كم مدة التسليم", (WAITING, "")),
    ("هل ينفع استخدم اختبار تي هنا", (WAITING, "")), ("ممكن رقمك", (WAITING, "")), ("من انت", (WAITING, "")),
    (NO_TEXT, (WAITING, "")), ("لا شكرا", (STOPPED, "")), ("مو مهتم", (STOPPED, "")),
    ("ما ابي احد يحلها لي ابي اتعلم البرمجة بنفسي", (WAITING, ""))])
def test_only_what_is_understood_is_answered(config, text, expected):
    assert decide(text, config["followup"]) == expected


@pytest.fixture
def talk(bot, config, lead, send, tmp_path):  # noqa: F811
    bot.handle(press(f"send:{lead.id}"))
    client = FakeClient()
    assert send(client) is True
    talks = Talks(client, config, SECRETS, tmp_path / "leads.db", tmp_path / "leads.csv")
    ids = iter(range(51, 99))

    def say(text, peer=99, message_id=None):
        client.sent.clear()
        asyncio.run(talks.on_incoming(peer, Obj(id=message_id or next(ids), message=text)))
        send(client, later=1)
        return [one[1] for one in client.sent]
    say.talks, say.client = talks, client
    return say


def test_a_student_is_followed_until_the_team_is_needed(bot, calls, talk, send):  # noqa: F811
    texts = followup_texts()
    assert talk("السلام عليكم") == [texts["intake"]]
    assert talk("تخصصي نظم معلومات والتسليم بعد اسبوعين") == [texts["ack"]]
    assert bot.store.talk(99)["status"] == WAITING
    assert talk("هلا") == []
    shown = calls[-1][1]
    assert "محتاج ردك" in shown["text"] and "رد تلقائي" in shown["text"] and "نظم معلومات" in shown["text"]


def test_a_number_waits_for_the_team_and_their_answer_goes_after_a_press(bot, calls, talk, send):  # noqa: F811
    assert talk("كم السعر؟ رقمي 0551234567") == []
    shown = calls[-1][1]["text"]
    assert "محتاج ردك" in shown and "ساب رقمه" in shown and "0551234567" not in shown
    lead_id = bot.store.talk(99)["lead_id"]
    assert bot.store.conn.execute("SELECT contact FROM contacts WHERE lead_id = ?", (lead_id,)).fetchone()[0] == "0551234567"
    card = bot.store.cards_of("talk:99")[-1][1]
    bot.handle({"message": {"message_id": 300, "chat": GROUP, "from": OWNER, "text": "عرض: 200 ريال خلال 3 أيام",
                            "reply_to_message": {"message_id": card}}})
    edit = [json for name, json in calls if name == "editMessageText"][-1]
    assert "200 ريال" in edit["text"] and "say:99" in str(edit["reply_markup"])
    talk.client.sent.clear()
    bot.handle(press("say:99", "السعر 200"))
    assert send(talk.client) is True and talk.client.sent[0][1] == "السعر 200"
    assert bot.store.talk(99)["status"] == OPEN


def test_the_same_ready_answer_is_not_repeated(bot, talk):  # noqa: F811
    assert talk("السلام عليكم") and talk("هلا") == []
    assert bot.store.talk(99)["status"] == WAITING


def test_several_lines_get_one_answer_and_a_question_after_a_greeting_cancels_it(bot, talk, send):  # noqa: F811
    async def two():
        for number, text in enumerate(("السلام عليكم", "فيه خصم؟")):
            await talk.talks.on_incoming(99, Obj(id=60 + number, message=text))
    talk.client.sent.clear()
    asyncio.run(two())
    assert send(talk.client) is False and send(talk.client, later=1) is False and not talk.client.sent


def test_stopping_ends_it_for_good(bot, talk):  # noqa: F811
    bot.handle(press("mute:99"))
    assert talk("السلام عليكم") == [] and bot.store.talk(99)["status"] == STOPPED


def test_a_hand_written_answer_silences_the_ready_ones(bot, talk):  # noqa: F811
    own = Obj(is_private=True, chat_id=99, message=Obj(message="نص 🎓 مقترح"))
    asyncio.run(talk.talks.on_outgoing(own))  # رسالة الزر نفسها
    assert bot.store.talk(99)["status"] == OPEN
    asyncio.run(talk.talks.on_outgoing(Obj(is_private=True, chat_id=99, message=Obj(message="هلا، معك أحمد"))))
    assert bot.store.talk(99)["status"] == MANUAL and talk("السلام عليكم") == []


def test_other_private_chats_and_old_messages_are_left_alone(bot, calls, talk):  # noqa: F811
    before = len(calls)
    assert talk("السلام عليكم", peer=5) == [] and talk("السلام عليكم", message_id=10) == []
    assert len(calls) == before and bot.store.talk(5) is None


def test_the_personal_account_reads_no_private_message(config, tmp_path):
    reader = telegram_reader.Reader(None, config, SECRETS, tmp_path / "a", tmp_path / "b")
    asyncio.run(reader.on_message(Obj(is_group=False, is_private=True)))  # لا يلمس الرسالة، وإلا رمى خطأ


def test_the_company_account_ignores_groups(talk):  # noqa: F811
    asyncio.run(talk.talks.on_private(Obj(is_private=False)))


def test_the_company_account_writes_to_students_only(config, tmp_path, monkeypatch):
    started = []

    class Account:
        def __init__(self, *_):
            pass

        async def connect(self):
            pass

        async def is_user_authorized(self):
            return True

        def add_event_handler(self, *_):
            pass

        async def disconnect(self):
            pass

    async def run(sender):
        started.append(sender.to_students)
    monkeypatch.setattr(telegram_reader, "company_ready", lambda: True)
    monkeypatch.setattr(telegram_reader, "ReadOnlyClient", Account)
    monkeypatch.setattr(telegram_reader, "_credentials", lambda _: (1, "h"))
    monkeypatch.setattr(telegram_reader.Sender, "run", run)
    asyncio.run(telegram_reader._run_company(config, SECRETS, tmp_path / "a", tmp_path / "b"))
    assert started == [True]


def test_a_limit_on_strangers_does_not_silence_who_answered(bot, talk):  # noqa: F811
    bot.store.queue_send("telegram-x", "x", "owner", "https://t.me/group1/8", status="stopped")
    assert talk("السلام عليكم") == [followup_texts()["intake"]]


def test_the_price_is_quoted_once_and_the_number_goes_to_the_team(bot, talk):  # noqa: F811
    price = followup_texts()["price"]
    assert talk("بكم؟") == [price] and "واتساب" in price
    assert bot.store.talk(99)["status"] == OPEN
    assert talk("كم السعر النهائي") == [] and bot.store.talk(99)["status"] == WAITING
    assert talk("٠٥٥ ١٢٣ ٤٥٦٧") == []
    assert bot.store.has_contact(bot.store.talk(99)["lead_id"])


@pytest.mark.parametrize("text, number", [
    ("رقمي +966 55 123 4567", "+966551234567"), ("https://wa.me/966551234567", "966551234567"),
    ("٠٥٥١٢٣٤٥٦٧", "0551234567"), ("رقمي الجامعي 441234567", None), ("2025-2026", None), ("السلام عليكم", None)])
def test_only_a_mobile_number_is_kept(text, number):
    assert mobile_in(text) == number
