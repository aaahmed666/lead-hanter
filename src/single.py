"""نسخة واحدة فقط من العمل نفسه، على Mac و Windows."""
import os
import stat
import sys
import threading
from contextlib import contextmanager
from pathlib import Path


@contextmanager
def only_one(path: Path):
    """يعطي False إذا كانت نسخة أخرى تعمل. القفل يزول وحده إذا توقفت العملية فجأة."""
    path.parent.mkdir(exist_ok=True)
    with path.open("w") as lock:
        yield _take(lock.fileno())


def _take(descriptor: int) -> bool:
    try:
        if sys.platform == "win32":
            import msvcrt
            msvcrt.locking(descriptor, msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        return False
    return True


def when_dashboard_stops(stop) -> None:
    """اللوحة تمسك الطرف الآخر من stdin؛ إذا توقفت أو أغلقته يتوقف العمل. من الطرفية لا ينتظر شيئًا."""
    try:
        if stat.S_ISCHR(os.fstat(0).st_mode):
            return
    except OSError:
        return

    def watch() -> None:
        try:
            while os.read(0, 1024):
                pass
        except OSError:
            pass
        stop()
    threading.Thread(target=watch, daemon=True).start()
