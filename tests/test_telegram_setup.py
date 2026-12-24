"""ربط البوت دون شبكة."""
import stat

import pytest
from dotenv import dotenv_values

from src import telegram_setup
from src.config import Secrets
from src.http import RequestFailed

TOKEN = "123456789:" + "A" * 35
CODE = "0123456789abcdef"
READY = Secrets(telegram_bot_token=TOKEN, telegram_chat_id="7")


@pytest.fixture
def telegram(monkeypatch):
    calls, replies = [], {"getMe": {"username": "my_bot"}, "getUpdates": [], "sendMessage": {}}

    def fake(method, url, json):
        name = url.rsplit("/", 1)[1]
        calls.append((name, json))
        if isinstance(replies[name], Exception):
            raise replies[name]
        return {"result": replies[name]}
    monkeypatch.setattr(telegram_setup, "request_json", fake)
    return calls, replies


def start(chat_id, text, kind="private"):
    return {"message": {"text": text, "chat": {"id": chat_id, "type": kind}}}


def test_token_is_checked_then_saved_for_the_owner_only(telegram, tmp_path):
    env = tmp_path / ".env"
    env.write_text("YOUTUBE_API_KEY=keep\nTELEGRAM_CHAT_ID=old\n")
    answer = telegram_setup.run({"step": "token", "token": f" {TOKEN} "}, Secrets(), env)
    assert answer["bot"] == "my_bot" and len(answer["code"]) == 16
    assert dotenv_values(env) == {"YOUTUBE_API_KEY": "keep", "TELEGRAM_CHAT_ID": "", "TELEGRAM_BOT_TOKEN": TOKEN}
    assert stat.S_IMODE(env.stat().st_mode) == 0o600


@pytest.mark.parametrize("token, failure, code", [
    ("abc", None, "telegram_token_invalid"),
    (TOKEN, RequestFailed(401, "Unauthorized"), "telegram_token_invalid"),
    (TOKEN, RequestFailed(None, "ConnectionError"), "telegram_unreachable")])
def test_bad_token_is_not_saved(telegram, tmp_path, token, failure, code):
    telegram[1]["getMe"] = failure
    assert telegram_setup.run({"step": "token", "token": token}, Secrets(), tmp_path / ".env") == {"error": code}
    assert not (tmp_path / ".env").exists()


def test_only_the_chat_with_the_code_is_linked(telegram, tmp_path):
    calls, replies = telegram
    env = tmp_path / ".env"
    data = {"step": "start", "code": CODE}
    replies["getUpdates"] = [start(1, "/start"), start(2, "/start wrong"), start(3, f"/start {CODE}", "group")]
    assert telegram_setup.run(data, READY, env) == {"error": "telegram_start_missing"}
    replies["getUpdates"].append(start(42, f"/start {CODE}"))
    assert telegram_setup.run(data, READY, env) == {"linked": True}
    assert dotenv_values(env)["TELEGRAM_CHAT_ID"] == "42"
    assert calls[-1][0] == "sendMessage" and calls[-1][1]["chat_id"] == 42


def test_test_message_needs_a_link_first(telegram, tmp_path):
    assert telegram_setup.run({"step": "test"}, Secrets(), tmp_path / ".env") == {"error": "telegram_not_ready"}
    assert telegram_setup.run({"step": "test"}, READY, tmp_path / ".env") == {"sent": True}
