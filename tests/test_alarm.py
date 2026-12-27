"""المنبّه: يبدأ مع CAPTCHA ويتوقف دائمًا بعدها. لا صوت ولا وميض أثناء الاختبار."""
import json
import subprocess
import sys
from types import SimpleNamespace

import pytest
from selenium.common.exceptions import StaleElementReferenceException

from src import alarm
from src.collectors import search_engine
from src.collectors.search_engine import EngineBlocked, SearchEngineCollector
from src.config import Secrets
from src.http import RequestFailed
from src.notifier import report_captcha


@pytest.fixture
def processes(monkeypatch):
    started = []

    class Fake:
        def __init__(self, args, **_):
            self.args, self.killed = args, False
            started.append(self)

        def kill(self):
            self.killed = True

        def wait(self):
            pass
    monkeypatch.setattr(alarm.subprocess, "Popen", Fake)
    monkeypatch.setattr(alarm.sys, "platform", "darwin")
    return started


def test_alarm_stops_even_when_the_wait_fails(processes):
    with pytest.raises(EngineBlocked):
        with alarm.calling_user(77):
            assert not processes[0].killed
            raise EngineBlocked
    assert processes[0].killed and processes[0].args[-1] == "77"


def test_search_goes_on_when_the_alarm_cannot_start(monkeypatch):
    def missing(*a, **k):
        raise OSError
    monkeypatch.setattr(alarm.sys, "platform", "darwin")
    monkeypatch.setattr(alarm.subprocess, "Popen", missing)
    with alarm.calling_user():
        pass


def test_browser_pid_is_the_child_of_our_driver(monkeypatch):
    seen = []

    def run(args, **_):
        seen.append(args)
        return SimpleNamespace(stdout="501\n502\n")
    monkeypatch.setattr(alarm.subprocess, "run", run)
    driver = SimpleNamespace(service=SimpleNamespace(process=SimpleNamespace(pid=9)))
    monkeypatch.setattr(alarm.sys, "platform", "darwin")
    assert alarm.browser_pid(driver) == 501 and seen == [["pgrep", "-P", "9"]]
    monkeypatch.setattr(alarm.sys, "platform", "win32")
    assert alarm.browser_pid(driver) == 501 and "ParentProcessId=9 " in seen[1][-1]
    assert alarm.browser_pid(object()) == 0


def test_captcha_calls_the_user_and_waits_for_the_page_to_settle(config, processes, monkeypatch):
    waits = []
    monkeypatch.setattr(search_engine.time, "sleep", waits.append)
    settings = {**config["search_engine"], "interactive": True}
    collector = SearchEngineCollector({**config, "search_engine": settings}, Secrets())
    engine = settings["engines"][0]
    answers = {engine["challenge"]: [], f"{engine['result']}, {engine['no_results']}": ["x"]}
    driver = SimpleNamespace(find_elements=lambda by, selector: answers[selector])
    collector._wait_for_user(driver, engine)
    assert len(processes) == 1 and processes[0].killed
    assert waits == [search_engine.SETTLE_SECONDS]


def test_page_redrawn_while_reading_is_read_again(config, monkeypatch):
    monkeypatch.setattr(search_engine.time, "sleep", lambda _: None)
    collector = SearchEngineCollector(config, Secrets())
    engine = config["search_engine"]["engines"][0]
    reads = []

    def read(result, _):
        reads.append(result)
        if len(reads) == 1:
            raise StaleElementReferenceException
        return "lead"
    monkeypatch.setattr(collector, "_to_lead", read)
    driver = SimpleNamespace(
        get=lambda url: None,
        find_elements=lambda by, selector: [] if selector == engine["challenge"] else ["result"])
    assert collector._search(driver, engine, "q") == ["lead"]
    assert len(reads) == 2


@pytest.mark.skipif(sys.platform != "darwin", reason="osascript")
@pytest.mark.parametrize("front_from, input_at, stopped_at, plays, flashed", [
    (3, range(5, 60), 5, 5, True),        # عاد وحرك الماوس: سكت فورًا
    (3, range(0, 60), 4, 4, True),        # كان يكتب في برنامج آخر: يُنبَّه أولًا
    (0, range(0, 60), 2, 1, False),       # يعمل في النافذة أصلًا: صوت واحد بلا وميض
    (3, [], 40, 15, True),                # النافذة أمامه وهو بعيد: يستمر
    (99, range(0, 60), 40, 15, True),     # يعمل في برنامج آخر: يستمر
])
def test_alarm_goes_quiet_once_the_user_is_there(front_from, input_at, stopped_at, plays, flashed):
    """يشغل حلقة alarm.js نفسها بساعة وشاشة وهميتين: بلا صوت ولا وميض."""
    machine = """
      let now = 0, plays = 0, flashed = false;
      const inputs = %s;
      try { callUser({
        isBrowserInFront: () => now >= %d,
        idleSeconds: () => Math.min(...inputs.filter((at) => at <= now).map((at) => now - at), 999),
        bringToFront: () => {}, play: () => { plays++; },
        show: (alpha) => { flashed = flashed || alpha > 0; },
        wait: (seconds) => { now += seconds; if (now >= 40) throw "limit"; },
      }); } catch (error) { if (error !== "limit") throw error; }
      return JSON.stringify([now, plays, flashed]);
    """ % ([at / 2 for at in range(0, 120) if at / 2 >= min(input_at, default=999)], front_from)
    script = "(() => {" + (alarm.HERE / "alarm.js").read_text(encoding="utf-8") + machine + "})()"
    result = subprocess.run(["osascript", "-l", "JavaScript", "-e", script], capture_output=True, text=True)
    assert result.stderr == ""
    assert json.loads(result.stdout) == [stopped_at, plays, flashed]


def test_captcha_message_goes_to_the_owner_or_the_group(monkeypatch):
    sent = []
    monkeypatch.setattr("src.notifier.request_json", lambda *args, **kwargs: sent.append(kwargs["json"]) or {})
    report_captcha(10, Secrets())
    assert not sent
    report_captcha(10, Secrets(telegram_bot_token="t", telegram_chat_id="42"))
    assert sent[0]["chat_id"] == "42" and "CAPTCHA" in sent[0]["text"]
    report_captcha(10, Secrets(telegram_bot_token="t", telegram_chat_id="42", telegram_owner_chat_id="7"))
    assert sent[1]["chat_id"] == "7"


def test_failed_captcha_message_does_not_stop_the_wait(monkeypatch):
    def refuse(*args, **kwargs):
        raise RequestFailed(500, "x")
    monkeypatch.setattr("src.notifier.request_json", refuse)
    report_captcha(10, Secrets(telegram_bot_token="t", telegram_chat_id="42"))
