"""زر الإرسال: لا يخرج إلا النص الظاهر، مرة واحدة، وإلى شخص واحد. دون شبكة."""
import asyncio
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace as Obj

import pytest
from telethon.errors import PeerFloodError, UserPrivacyRestrictedError
from telethon.tl.types import InputPeerChannel, InputPeerUser, User

from src import bot as bot_module
from src import notifier, telegram_setup
from src.bot import Bot
from src.cards import card_text, keyboard, shown_reply
from src.config import Secrets
from src.http import RequestFailed
from src.models import Lead
from src.outbox import Sender
from src.telegram_reader import ReadOnlyClient

SECRETS = Secrets(telegram_bot_token="t", telegram_chat_id="-100", telegram_owner_chat_id="7")
OWNER = {"id": 7, "first_name": "Ahmed"}
MATE = {"id": 8, "first_name": "Atef"}
STUDENT = {"id": 99, "first_name": "نورة"}
GROUP = {"id": -100, "type": "supergroup"}
PERSON = InputPeerUser(99, 1)


def shown(text, message_id=101):
    """الرسالة كما يعيدها تيليجرام، وقبل النص رمز من وحدتي UTF-16."""
    head = "✈️🔔 طلب\n"
    size = lambda part: len(part.encode("utf-16-le")) // 2  # noqa: E731
    return {"message_id": message_id, "chat": GROUP, "text": f"{head}{text}\nبعده",
            "entities": [{"type": "code", "offset": size(head), "length": size(text)}]}


def press(data, text="نص 🎓 مقترح", user=OWNER, chat=GROUP):
    return {"callback_query": {"id": "q", "data": data, "from": user, "message": {**shown(text), "chat": chat}}}


def reply(text, to=101):
    return {"message": {"message_id": 200, "chat": GROUP, "from": OWNER, "text": text,
                        "reply_to_message": {"message_id": to, "text": "🔔 كتب للبوت"}}}


class FakeClient:
    def __init__(self, error=None, writer=None):
        self.error, self.sent, self.address = error, [], PERSON
        self.writer = writer or User(id=99)

    async def get_input_entity(self, group):
        return PERSON if isinstance(group, int) else group

    async def public_group(self, username):
        return username

    async def get_messages(self, group, ids):
        async def sender():
            return self.writer

        async def peer():
            return self.address
        return Obj(id=ids, get_sender=sender, get_input_sender=peer)

    async def send_private(self, person, text):
        if self.error:
            raise self.error
        self.sent.append((person, text))
        return 50


@pytest.fixture
def calls(monkeypatch):
    made = []

    def fake(method, url, json, **_):
        name = url.rsplit("/", 1)[1]
        made.append((name, json))
        if name == "getChatMember":
            return {"result": {"status": "left"}}
        if json.get("chat_id") == "13":
            raise RequestFailed(403, "blocked")
        return {"result": {"message_id": 100 + len(made)}}
    monkeypatch.setattr(notifier, "request_json", fake)
    return made


@pytest.fixture
def lead():
    return Lead("telegram", "ابي احد يساعدني في مشروع التخرج", "https://t.me/group1/5", score=9, service="project")


@pytest.fixture
def bot(tmp_path, calls, lead, monkeypatch):
    monkeypatch.setattr(bot_module, "company_ready", lambda: True)
    one = Bot(SECRETS, tmp_path / "leads.db", tmp_path / "leads.csv", tmp_path / "lessons.md")
    one.store.save_new([lead])
    notifier.send_digest([lead], SECRETS, one.store)
    one.store.save_providers([("telegram-shop", Lead("telegram", "تصميم عروض", "https://t.me/group1/6")),
                              ("x-shop", Lead("x", "تدقيق", "https://x.com/shop/status/1"))])
    yield one
    one.close()


@pytest.fixture
def send(bot, config, tmp_path):
    def run(client, later=0, to_students=True):
        sender = Sender(client, config, SECRETS, tmp_path / "leads.db", tmp_path / "leads.csv", to_students)
        return asyncio.run(sender.send_next(datetime.now(timezone.utc) + timedelta(minutes=later)))
    return run


def said(calls):
    return next(json["text"] for name, json in reversed(calls) if name == "answerCallbackQuery")


def test_only_the_text_on_the_card_is_sent_and_only_once(bot, calls, lead, send):
    data = keyboard(lead)["inline_keyboard"][1][0]["callback_data"]
    client = FakeClient()
    assert send(client) is False  # لا شيء دون ضغطة
    bot.handle(press(data, user=MATE))
    bot.handle(press(data))
    assert "قبل كده" in said(calls)
    assert send(client) is True and send(client) is False
    assert client.sent == [(PERSON, "نص 🎓 مقترح")]
    assert bot.store.get(lead.id)[1]["status"] == "replied"
    edit = [json for name, json in calls if name == "editMessageText"][-1]
    assert "اتبعتت" in edit["text"] and "Atef" in edit["text"]
    bot.handle(press(data, "نص آخر"))
    assert send(client) is False and len(client.sent) == 1


def test_strangers_cannot_press(bot, lead, send):
    bot.handle(press(f"send:{lead.id}", user=STUDENT, chat={"id": 99, "type": "private"}))
    assert send(FakeClient()) is False


@pytest.mark.parametrize("client, why", [
    (FakeClient(UserPrivacyRestrictedError(None)), "قافل"),
    (FakeClient(writer=User(id=5, bot=True)), "مش حساب شخص"),
    (FakeClient(writer=Obj(title="قناة")), "مش حساب شخص"),
    (FakeClient(ConnectionError()), "اتأكد")])
def test_a_failure_is_told_and_the_request_stays_open(bot, calls, lead, send, client, why):
    bot.handle(press(f"send:{lead.id}"))
    assert send(client) is False
    assert why in calls[-1][1]["text"] and bot.store.get(lead.id)[1]["status"] == "new"


def test_a_telegram_limit_stops_sending_for_the_day(bot, calls, lead, send):
    bot.handle(press(f"send:{lead.id}"))
    send(FakeClient(PeerFloodError(None)))
    client = FakeClient()
    bot.handle(press(f"send:{lead.id}"))
    assert send(client) is False and not client.sent and "أوقف" in calls[-1][1]["text"]
    bot.handle(press("tellB:telegram-shop", "كم السعر؟"))  # الحساب نفسه قد يسأل المعلنين
    assert send(client, to_students=False) is False and not client.sent


def test_a_late_press_or_a_changed_decision_is_not_sent(bot, lead, send):
    client = FakeClient()
    bot.handle(press(f"send:{lead.id}"))
    assert send(client, later=60) is False
    bot.handle(press(f"send:{lead.id}"))
    bot.store.decide(lead.id, status="ignored")
    assert send(client) is False and not client.sent


def test_the_daily_limit_holds(bot, config, lead, send):
    for number in range(config["telegram_sender"]["per_day"]):
        bot.store.queue_send(f"old-{number}", "x", "owner", "https://t.me/group1/1", status="sent")
    client = FakeClient()
    bot.handle(press(f"send:{lead.id}"))
    assert send(client) is False and not client.sent


@pytest.mark.parametrize("typed, expected", [
    ("رد: أهلًا، متى التسليم؟", "أهلًا، متى التسليم؟"), ("عرض: 200 ريال خلال 3 أيام", "عرض السعر 200 ريال خلال 3 أيام.")])
def test_the_text_can_be_changed_before_sending(bot, calls, lead, typed, expected):
    bot.handle(reply(typed))
    edit = [json for name, json in calls if name == "editMessageText"][-1]
    assert edit["message_id"] == 101 and expected in edit["text"].split("<code>")[1]
    assert not bot.lessons_path.exists() and bot.store.next_send() is None


def test_the_offer_button_asks_for_the_price_and_invents_none(bot, calls, lead):
    bot.handle(press(f"offer:{lead.id}"))
    assert "عرض:" in said(calls) and bot.store.next_send() is None
    assert "ريال" not in card_text(lead).split("<code>")[1].split("</code>")[0]


def test_a_provider_is_asked_from_the_card_and_a_stopped_one_is_not(bot, calls, send):
    client = FakeClient()
    bot.handle(press("tellB:telegram-shop", "كم السعر؟"))
    assert send(client) is False  # حساب الشركة لا يسأل عن الأسعار
    assert send(client, to_students=False) is True
    saved = bot.store.provider("telegram-shop")
    assert (saved["status"], saved["task"]) == ("asked", "B")
    bot.store.add_message("telegram-shop", "them", "وش المطلوب؟")
    bot.show_provider("telegram-shop")
    assert "tell:telegram-shop" in str(calls[-1][1]["reply_markup"]) and "شكرًا لردكم" in calls[-1][1]["text"]
    bot.handle(press("tell:telegram-shop", "15 شريحة"))
    bot.store.stop_provider("telegram-shop")
    assert send(client, to_students=False) is False and len(client.sent) == 1
    bot.handle(press("tellB:x-shop", "كم السعر؟"))  # لا طريق رسمي على إكس
    assert send(client, to_students=False) is False


def test_a_student_is_never_written_to_from_the_personal_account(bot, calls, lead, send, monkeypatch):
    client = FakeClient()
    bot.handle(press(f"send:{lead.id}"))
    assert send(client, to_students=False) is False and not client.sent
    assert send(client) is True
    monkeypatch.setattr(bot_module, "company_ready", lambda: False)
    bot.store.decide(lead.id, status="new")
    bot.handle(press(f"send:{lead.id}", "نص آخر"))
    assert "حساب الشركة" in said(calls) and send(client) is False


def test_the_daily_price_question_goes_by_itself_from_the_personal_account(bot, send):
    asks = [{"id": "telegram-shop", "task": "B"}, {"id": "x-shop", "task": "D"}]
    for _ in range(2):
        telegram_setup.run({"step": "asks", "asks": asks}, SECRETS, store=bot.store)
    client = FakeClient()
    assert send(client) is False and send(client, to_students=False) is True
    assert send(client, to_students=False) is False and len(client.sent) == 1 and "نسخة" not in client.sent[0][1]
    assert [bot.store.provider(one)["status"] for one in ("telegram-shop", "x-shop")] == ["asked", "new"]


def test_a_note_reaches_the_group_and_a_need_stays_until_it_is_met(bot, calls):
    note = telegram_setup.run({"step": "note", "kind": "need", "text": "راجع البوست"}, SECRETS, store=bot.store)
    assert note["sent"] and "محتاج منك: راجع البوست" in calls[-1][1]["text"]
    met = {"step": "met", "id": note["id"]}
    assert [telegram_setup.run(met, SECRETS, store=bot.store)["met"] for _ in range(2)] == [True, False]
    assert telegram_setup.run({"step": "note", "kind": "x", "text": "a"}, SECRETS, store=bot.store) == {"error": "invalid_note"}


def private(user, **more):
    return {"message_id": 1, "chat": {"id": user["id"], "type": "private"}, "from": user, "text": "السلام عليكم", **more}


@pytest.mark.parametrize("kind, more, peer", [
    ("message", {}, "99"), ("business_message", {"business_connection_id": "abc"}, "99:abc")])
def test_who_wrote_to_us_is_answered_after_a_press(bot, calls, kind, more, peer):
    bot.handle({kind: private(STUDENT, **more)})
    alert = calls[-1][1]
    assert alert["chat_id"] == "-100"
    data = alert["reply_markup"]["inline_keyboard"][0][0]["callback_data"]
    assert data == f"dm:{peer}"
    bot.handle(reply("رد: أهلًا بك", to=100 + len(calls)))
    assert "أهلًا بك" in [json for name, json in calls if name == "editMessageText"][-1]["text"]
    for _ in range(2):
        bot.handle(press(data, "أهلًا بك"))
    out = [json for name, json in calls if name == "sendMessage" and json["chat_id"] == "99"]
    assert len(out) == 1 and out[0]["text"] == "أهلًا بك"
    assert out[0].get("business_connection_id") == more.get("business_connection_id")


def test_a_refused_answer_can_be_tried_again(bot, calls):
    bot.handle(press("dm:13", "أهلًا"))
    assert "ما اتبعتتش" in said(calls)
    bot.handle(press("dm:13", "أهلًا"))
    assert "ما اتبعتتش" in said(calls)


def test_the_account_never_writes_in_a_group():
    async def call():
        await ReadOnlyClient(None, 1, "hash").send_private(InputPeerChannel(1, 1), "x")
    with pytest.raises(PermissionError):
        asyncio.run(call())


def test_no_code_entity_means_nothing_to_send():
    assert shown_reply({"text": "كلام"}) == ""


def test_one_person_with_two_requests_gets_one_first_message(bot, calls, lead, send):
    other = Lead("telegram", "احد يعرف احد يشرح برمجة", "https://t.me/group1/9", score=8)
    bot.store.save_new([other])
    client = FakeClient()
    for one in (lead, other):
        bot.handle(press(f"send:{one.id}", f"نص {one.id}"))
        send(client)
    assert len(client.sent) == 1 and "كلمناه" in calls[-1][1]["text"]


def test_a_writer_without_an_address_is_reached_through_the_message(bot, lead, send):
    client = FakeClient()
    client.address = None
    bot.handle(press(f"send:{lead.id}"))
    assert send(client) is True
    person = client.sent[0][0]
    assert (person.user_id, person.msg_id) == (99, 5) and bot.store.talk(99)["status"] == "open"


def ask_all(store, count):
    store.save_providers([(f"shop-{i}", Lead("telegram", f"نحل مشاريع {i}", f"https://t.me/shops/{i}"))
                          for i in range(1, count + 1)])
    asks = [{"id": f"shop-{i}", "task": "B"} for i in range(1, count + 1)]
    return telegram_setup.run({"step": "asks", "asks": asks}, SECRETS, store=store)


def test_price_questions_stop_at_the_day_limit_and_the_rest_wait(bot, calls, config):
    limit = config["telegram_sender"]["per_day"]
    assert ask_all(bot.store, 10) == {"sent": True, "cards": limit}
    assert bot.store.waiting_asks() == limit and not any("❌" in str(call) for call in calls)
    assert bot.store.provider("shop-10")["status"] == "new"
    assert ask_all(bot.store, 10)["cards"] == 0


def test_no_price_question_while_telegram_refuses(bot):
    sent = bot.store.queue_send("provider:x", "a", "auto", "https://t.me/a/1")
    bot.store.end_send(sent, "stopped")
    assert ask_all(bot.store, 2)["cards"] == 0 and bot.store.waiting_asks() == 0
