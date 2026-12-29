"""أزرار تيليجرام والملاحظات وتنبيه من يكتب لنا، دون شبكة."""
import threading

import pytest

from src import bot as bot_module
from src import notifier, telegram_setup
from src.bot import Bot, poll
from src.cards import LOOKS, card_text, keyboard
from src.config import Secrets
from src.db import LeadStore
from src.http import RequestFailed
from src.models import Lead
from src.provider_talk import ask_message, card

SECRETS = Secrets(telegram_bot_token="t", telegram_chat_id="-100", telegram_owner_chat_id="7")
OWNER = {"id": 7, "first_name": "Ahmed"}
MATE = {"id": 8, "first_name": "Atef"}
STUDENT = {"id": 99, "first_name": "<b>نورة</b>"}
GROUP = {"id": -100, "type": "supergroup"}
QUESTION = "محتاج حد يساعدني في مشروع التخرج"


@pytest.fixture
def sent(monkeypatch):
    calls = []

    def fake(method, url, json, **kwargs):
        name = url.rsplit("/", 1)[1]
        calls.append((name, json))
        if name == "getChatMember":
            return {"result": {"status": "member" if json["user_id"] in (7, 8) else "left"}}
        return {"result": {"message_id": 100 + len(calls)}}
    monkeypatch.setattr(notifier, "request_json", fake)
    monkeypatch.setattr(telegram_setup, "request_json", fake)
    return calls


@pytest.fixture
def lead():
    return Lead("x", QUESTION, "https://x.com/a/status/1", score=9, service="project")


@pytest.fixture
def bot(tmp_path, sent, lead):
    one = Bot(SECRETS, tmp_path / "leads.db", tmp_path / "leads.csv", tmp_path / "lessons.md")
    one.store.save_new([lead])
    notifier.send_digest([lead], SECRETS, one.store)
    yield one
    one.close()


def press(action, lead, user=OWNER, chat=GROUP):
    return {"callback_query": {"id": "q", "data": f"{action}:{lead.id}", "from": user,
                               "message": {"message_id": 101, "chat": chat}}}


def test_requests_from_every_platform_reach_the_group_each_with_its_own_look(bot, sent):
    platforms = [*LOOKS, "other"]
    found = [Lead(one, f"{QUESTION} {one}", f"https://e.com/{one}", score=9, country="sa",
                  published_at="2026-12-28T00:56:18+00:00") for one in platforms]
    bot.store.save_new(found)
    pending = bot.store.pending(7, 50, 30)
    assert {lead.platform for lead in pending} == set(platforms)
    assert notifier.send_digest(pending, SECRETS, bot.store) == len(platforms)
    texts = [json["text"] for name, json in sent[-len(platforms):]]
    assert {json["chat_id"] for _, json in sent[-len(platforms):]} == {"-100"}
    assert len({text.split(" ")[0] for text in texts}) == len(platforms)
    assert all("طالب على" in text and "28/12 03:56" in text and "💰" not in text for text in texts)
    assert bot.store.pending(7, 50, 30) == []


def decision(bot, lead):
    return bot.store.get(lead.id)[1]


def names(sent):
    return [name for name, _ in sent]


def test_card_has_a_draft_to_copy_and_a_button_for_each_decision(lead):
    lead.text = "سؤال <script> & مشروع"
    text = card_text(lead)
    assert "&lt;script&gt; &amp;" in text and "<code>" in text
    link, suggested, actions = keyboard(lead)["inline_keyboard"]
    assert suggested[0]["url"].startswith("https://x.com/intent/post?in_reply_to=1&text=")
    assert link[0]["url"] == lead.url
    assert [b["callback_data"].split(":")[0] for b in actions] == ["replied", "skip", "wrong"]
    assert all(len(b["callback_data"].encode()) <= 64 for b in actions)
    lead.id, lead.url = "website-" + "a" * 64, ""
    assert keyboard(lead) == {"inline_keyboard": []}


@pytest.mark.parametrize("action, expected", [
    ("replied", {"status": "replied", "assignee": "owner", "feedback": None}),
    ("skip", {"status": "ignored", "assignee": None, "feedback": None}),
    ("wrong", {"status": "new", "assignee": None, "feedback": "irrelevant"})])
def test_a_button_records_the_decision_and_can_be_taken_back(bot, sent, lead, action, expected):
    bot.handle(press(action, lead))
    assert expected.items() <= decision(bot, lead).items()
    assert bool(decision(bot, lead)["stage_at"]) is (action == "replied")
    name, edit = sent[-1]
    assert name == "editMessageText" and "Ahmed" in edit["text"]
    bot.handle(press("undo", lead))
    assert decision(bot, lead) == {"status": "new", "stage_at": None, "assignee": None, "feedback": None, "note": None}


def test_two_people_do_not_answer_the_same_student(bot, sent, lead):
    bot.handle(press("replied", lead))
    first = decision(bot, lead)
    bot.handle(press("replied", lead, MATE))
    bot.handle(press("skip", lead, MATE))
    assert decision(bot, lead) == first
    assert "قبل كده" in next(json["text"] for name, json in reversed(sent) if name == "answerCallbackQuery")


def test_buttons_work_in_the_team_chat_only(bot, lead):
    bot.handle(press("replied", lead, STUDENT, {"id": 99, "type": "private"}))
    bot.handle({"callback_query": {"id": "q", "data": "drop:x", "from": OWNER,
                                   "message": {"message_id": 1, "chat": GROUP}}})
    assert decision(bot, lead)["status"] == "new"


def note(text, reply_to=101, user=OWNER):
    return {"message": {"message_id": 200, "chat": GROUP, "from": user, "text": text,
                        "reply_to_message": {"message_id": reply_to}}}


def test_a_reply_to_a_card_is_a_lesson_without_contact_details(bot, sent, lead):
    bot.handle(press("wrong", lead))
    bot.handle(note("ده إعلان | رقمه 0551234567"))
    bot.handle(note("ومكرر", user=MATE))
    assert decision(bot, lead)["note"] == "ده إعلان / رقمه [محذوف]\nومكرر"
    lines = [line for line in bot.lessons_path.read_text(encoding="utf-8").splitlines() if line.startswith("- ")]
    assert len(lines) == 2 and "غلط" in lines[0] and lead.id in lines[0] and "0551234567" not in lines[0]
    assert sent[-1][1]["reply_parameters"] == {"message_id": 200}


def test_other_talk_in_the_group_is_ignored(bot, sent, lead):
    before = len(sent)
    bot.handle(note("كلام", reply_to=5))
    bot.handle({"message": {"message_id": 3, "chat": GROUP, "from": MATE, "text": "صباح الخير"}})
    assert len(sent) == before and not bot.lessons_path.exists()


def private(user, text="السلام عليكم", **more):
    return {"message_id": 1, "chat": {"id": user["id"], "type": "private"}, "from": user, "text": text, **more}


@pytest.mark.parametrize("kind", ["message", "business_message"])
def test_a_student_who_writes_reaches_the_group_and_gets_no_answer(bot, sent, kind):
    before = len(sent)
    bot.handle({kind: private(STUDENT, "ابي <مساعدة>")})
    bot.handle({kind: private(STUDENT, "سطر ثاني")})
    alerts = [json for name, json in sent[before:] if name == "sendMessage"]
    assert len(alerts) == 1 and alerts[0]["chat_id"] == "-100"
    assert "tg://user?id=99" in alerts[0]["text"] and "&lt;مساعدة&gt;" in alerts[0]["text"]
    assert "<b>نورة" not in alerts[0]["text"]


def test_the_team_and_its_own_answers_raise_no_alert(bot, sent):
    before = len(sent)
    bot.handle({"message": private(OWNER)})
    bot.handle({"message": private(MATE)})
    bot.handle({"business_message": {**private(STUDENT), "from": MATE}})
    assert "sendMessage" not in names(sent[before:])


def test_polling_survives_a_bad_update_and_a_lost_connection(bot, monkeypatch):
    stopped, handled, offsets = threading.Event(), [], []
    answers = [RequestFailed(None, "down"), [{"update_id": 5}, {"update_id": 6}], []]

    def fake(method, secrets, offset, **_):
        offsets.append(offset)
        answer = answers.pop(0)
        if not answers:
            stopped.set()
        if isinstance(answer, Exception):
            raise answer
        return answer

    def handle(update):
        handled.append(update["update_id"])
        raise ValueError("bad")
    monkeypatch.setattr(bot_module, "call", fake)
    monkeypatch.setattr(bot_module, "REST_SECONDS", 0)
    monkeypatch.setattr(bot, "handle", handle)
    assert poll(bot, stopped) == 0
    assert handled == [5, 6] and offsets == [0, 0, 7]


def test_a_refused_token_stops_the_bot(bot, monkeypatch):
    def refuse(*_, **__):
        raise RequestFailed(401, "Unauthorized")
    monkeypatch.setattr(bot_module, "call", refuse)
    assert poll(bot, threading.Event()) == 2
    assert bot_module.run(Secrets(), None, None, None) == 2


def test_the_daily_summary_sends_only_requests_not_sent_as_cards(tmp_path, sent, lead):
    store = LeadStore(tmp_path / "leads.db", tmp_path / "leads.csv")
    other = Lead("x", "ابي احد يشرح لي", "https://x.com/a/status/2", score=8)
    store.save_new([lead, other])
    data = {"step": "daily", "text": "ملخص", "leads": [lead.id, other.id, "missing"]}
    assert telegram_setup.run({**data, "leads": [lead.id]}, SECRETS, store=store) == {"sent": True, "cards": 1}
    assert telegram_setup.run(data, SECRETS, store=store) == {"sent": True, "cards": 1}
    assert telegram_setup.run(data, Secrets(), store=store) == {"error": "telegram_not_ready"}
    store.close()


def test_links_go_to_the_owner_alone(sent):
    assert telegram_setup.run({"step": "owner", "text": "رابط"}, SECRETS) == {"sent": True}
    assert sent[-1][1]["chat_id"] == "7"
    no_owner = Secrets(telegram_bot_token="t", telegram_chat_id="-100")
    assert telegram_setup.run({"step": "owner", "text": "رابط"}, no_owner) == {"error": "telegram_not_ready"}


AD = Lead("x", "تدقيق لغوي <معتمد>", "https://x.com/shop/status/1")


@pytest.fixture
def ask(bot, sent):
    bot.store.save_providers([("x-shop", AD)])
    data = {"step": "asks", "asks": [{"id": "x-shop", "task": "D"}]}
    assert telegram_setup.run(data, SECRETS, store=bot.store) == {"sent": True, "cards": 1}
    assert telegram_setup.run(data, SECRETS, store=bot.store) == {"sent": True, "cards": 0}
    return sent[-1][1]


def press_provider(action, user=OWNER):
    return {"callback_query": {"id": "q", "data": f"{action}:x-shop", "from": user,
                               "message": {"message_id": 102, "chat": GROUP}}}


def test_a_provider_message_goes_to_the_team_and_never_to_the_provider(bot, sent, ask):
    assert ask["chat_id"] == "-100" and f"<code>{ask_message('D')}</code>" in ask["text"] and "&lt;معتمد&gt;" in ask["text"]
    assert "حسابك الشخصي" in ask["text"]
    assert {json["chat_id"] for name, json in sent if name == "sendMessage"} == {"-100"}
    assert all(len(b["callback_data"].encode()) <= 64 for b in ask["reply_markup"]["inline_keyboard"][1])


def test_who_wrote_to_a_provider_is_recorded_once(bot, sent, ask):
    bot.handle(press_provider("askD", MATE))
    bot.handle(press_provider("askD"))
    bot.handle(press_provider("unfit"))
    saved = bot.store.provider("x-shop")
    assert (saved["status"], saved["task"], saved["asked_by"]) == ("asked", "D", "Atef") and saved["asked_at"]
    bot.handle(note("السعر 200 ريال، رقمي 0551234567", reply_to=102))
    assert bot.store.provider("x-shop")["note"] == "السعر 200 ريال، رقمي [محذوف]"
    assert "الأسعار" in sent[-1][1]["text"] and not bot.lessons_path.exists()


def test_the_group_follows_the_whole_conversation(bot, sent, ask):
    assert "نسخة" not in ask_message("D")  # نسأل مثل أي عميل، بلا اسم الشركة
    bot.handle(press_provider("askD", MATE))
    bot.handle(note("السعر 200 <ريال>، رقمي 0551234567", reply_to=102))
    bot.handle(note("رديت: تمام، نبدأ بكرة", reply_to=102, user=MATE))
    assert "ردنا" in sent[-1][1]["text"]
    name, shown = [one for one in sent if one[0] == "editMessageText"][-1]
    text = shown["text"]
    assert (shown["chat_id"], shown["message_id"]) == ("-100", 102) and AD.url in text
    assert text.startswith("💰💰💰 <b>معلن على إكس")
    places = [text.index(part) for part in ("معتمد", "10,000", "200 &lt;ريال&gt;", "تمام، نبدأ بكرة")]
    assert "مستنيين رده" in text and places == sorted(places) and "إحنا (Atef)" in text and "0551234567" not in text
    assert [one["side"] for one in bot.store.messages("x-shop")] == ["us", "them", "us"]
    assert bot.store.provider("x-shop")["note"].startswith("السعر 200")


def test_a_change_in_the_dashboard_reaches_the_group(bot, sent, ask):
    bot.store.answer_provider("x-shop", "D", "Atef", "كم السعر؟")
    talk = {"step": "talk", "id": "x-shop", "fresh": True, "answer": "250 ريال", "by": "Atef"}
    assert telegram_setup.run(talk, SECRETS, store=bot.store) == {"sent": True, "cards": 1}
    assert [name for name, _ in sent[-2:]] == ["editMessageText", "sendMessage"]
    assert "كم السعر؟" in sent[-1][1]["text"] and "250 ريال" in sent[-1][1]["text"]
    assert "رد علينا" in sent[-1][1]["text"] and "مستنيين رده" not in sent[-1][1]["text"]
    # الرد على أي من الرسالتين يصل إلى المعلن نفسه
    bot.handle(note("خلال يومين", reply_to=100 + len(sent)))
    assert bot.store.messages("x-shop")[-1]["text"] == "خلال يومين"
    assert telegram_setup.run({"step": "talk", "id": "nope"}, SECRETS, store=bot.store) == {"sent": True, "cards": 0}


def buttons(json):
    return [b.get("callback_data", "").split(":")[0] for row in json["reply_markup"]["inline_keyboard"] for b in row]


@pytest.mark.parametrize("price, status", [(None, "asked"), (250, "quoted")])
def test_a_conversation_can_be_stopped_and_taken_up_again(bot, sent, ask, price, status):
    bot.handle(press_provider("askD"))
    if price:
        bot.store.conn.execute("UPDATE providers SET price = ?, status = 'quoted'", (price,))
    bot.show_provider("x-shop")
    assert "stop" in buttons(sent[-1][1])
    bot.handle(press_provider("stop", MATE))
    bot.handle(press_provider("stop"))
    saved = bot.store.provider("x-shop")
    assert (saved["status"], saved["price"]) == ("closed", price)
    assert "متوقفة" in sent[-1][1]["text"] and buttons(sent[-1][1])[-1] == "resume"
    bot.handle(press_provider("resume"))
    assert bot.store.provider("x-shop")["status"] == status and "stop" in buttons(sent[-1][1])


def test_only_a_started_conversation_can_be_stopped(bot, sent, ask):
    bot.handle(press_provider("stop"))
    assert bot.store.provider("x-shop")["status"] == "new"
    bot.handle(press_provider("unfit"))
    bot.handle(press_provider("resume"))
    assert bot.store.provider("x-shop")["status"] == "closed"


def test_a_long_conversation_fits_in_one_message(bot, ask):
    for _ in range(30):
        bot.store.add_message("x-shop", "them", "ا" * 600)
    text, _ = card(bot.store.provider("x-shop"), bot.store.messages("x-shop"), "D")
    assert len(text) < 4096 and "الأقدم" in text


def test_a_provider_can_be_put_aside(bot, ask):
    bot.handle(press_provider("askZ"))
    assert bot.store.provider("x-shop")["status"] == "new"
    bot.handle(press_provider("unfit"))
    assert bot.store.provider("x-shop")["status"] == "closed"
