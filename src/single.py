"""نسخة واحدة فقط من العمل نفسه، على Mac و Windows."""
import sys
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
