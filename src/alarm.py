"""منبّه يستدعي المستخدم حين يتوقف البحث على CAPTCHA: صوت، ووميض فوق كل البرامج، ونافذة Chrome في المقدمة."""
import logging
import subprocess
import sys
import threading
import time
from contextlib import contextmanager
from pathlib import Path

log = logging.getLogger(__name__)
HERE = Path(__file__).parent
COMMANDS = {"darwin": ["osascript", "-l", "JavaScript", str(HERE / "alarm.js")],
            "win32": [sys.executable, str(HERE / "alarm_windows.py")]}
TEST_SECONDS = 5
# المهلة أطول من هذا لمن يحلها عن بعد، ولا داعي أن يرن الجهاز طوالها
MAX_RING_SECONDS = 180


def browser_pid(driver) -> int:
    """نسخة Chrome التي فتحتها الأداة، لا Chrome الذي تستخدمه أنت. 0 إذا تعذر معرفتها."""
    try:
        parent = str(driver.service.process.pid)
        # على Windows لدى chromedriver عملية نافذة أوامر أيضًا، فيُطلب chrome.exe بالاسم
        ask = ["powershell", "-NoProfile", "-Command",
               f"(Get-CimInstance Win32_Process -Filter \"ParentProcessId={parent} AND Name='chrome.exe'\").ProcessId"
               ] if sys.platform == "win32" else ["pgrep", "-P", parent]
        found = subprocess.run(ask, capture_output=True, text=True, timeout=15)
        return int(found.stdout.split()[0])
    except (AttributeError, OSError, IndexError, ValueError, subprocess.SubprocessError):
        return 0


@contextmanager
def calling_user(pid: int = 0):
    """يستمر حتى تنتهي الكتلة: بحل CAPTCHA أو بانتهاء المهلة. فشل المنبّه لا يوقف البحث."""
    process = timer = None
    if sys.platform in COMMANDS:
        try:
            process = subprocess.Popen([*COMMANDS[sys.platform], str(pid)],
                                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            timer = threading.Timer(MAX_RING_SECONDS, process.kill)
            timer.daemon = True
            timer.start()
        except OSError:
            log.warning("تعذر تشغيل المنبّه")
    try:
        yield
    finally:
        if timer:
            timer.cancel()
        if process:
            process.kill()
            process.wait()


def try_alarm(seconds: float = TEST_SECONDS) -> dict:
    with calling_user():
        time.sleep(seconds)
    return {"played": True}
