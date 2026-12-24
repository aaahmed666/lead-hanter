"""منبّه يستدعي المستخدم حين يتوقف البحث على CAPTCHA: صوت، ووميض فوق كل البرامج، ونافذة Chrome في المقدمة."""
import logging
import subprocess
import sys
import time
from contextlib import contextmanager
from pathlib import Path

log = logging.getLogger(__name__)
SCRIPT = Path(__file__).with_name("alarm.js")
TEST_SECONDS = 5


def browser_pid(driver) -> int:
    """نسخة Chrome التي فتحتها الأداة، لا Chrome الذي تستخدمه أنت. 0 إذا تعذر معرفتها."""
    try:
        parent = str(driver.service.process.pid)
        found = subprocess.run(["pgrep", "-P", parent], capture_output=True, text=True, timeout=5)
        return int(found.stdout.split()[0])
    except (AttributeError, OSError, IndexError, ValueError, subprocess.SubprocessError):
        return 0


@contextmanager
def calling_user(pid: int = 0):
    """يستمر حتى تنتهي الكتلة: بحل CAPTCHA أو بانتهاء المهلة. فشل المنبّه لا يوقف البحث."""
    process = None
    if sys.platform == "darwin":
        try:
            process = subprocess.Popen(["osascript", "-l", "JavaScript", str(SCRIPT), str(pid)],
                                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except OSError:
            log.warning("تعذر تشغيل المنبّه")
    try:
        yield
    finally:
        if process:
            process.kill()
            process.wait()


def try_alarm(seconds: float = TEST_SECONDS) -> dict:
    with calling_user():
        time.sleep(seconds)
    return {"played": True}
