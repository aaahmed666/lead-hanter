"""منبّه Windows: صوت، ونافذة البحث في المقدمة مع وميض شريطها. يسكت عند أول حركة والنافذة أمامك.

يعمل عبر: python alarm_windows.py <رقم عملية Chrome أو 0>
"""
import ctypes
import sys
import time
import winsound
from ctypes import wintypes

CALLS_LOUD = 12  # أول 12 ثانية متواصلة، وبعدها تذكير كل 8 ثوان
REMIND_EVERY = 8
JUST_NOW = 1.0
TOPMOST, NOT_TOPMOST = -1, -2
KEEP_PLACE = 0x0001 | 0x0002  # SWP_NOSIZE | SWP_NOMOVE
RESTORE = 9
FLASH_UNTIL_SEEN = 0x3 | 0xC  # FLASHW_ALL | FLASHW_TIMERNOFG

user32 = ctypes.WinDLL("user32")
user32.GetForegroundWindow.restype = wintypes.HWND
user32.SetWindowPos.argtypes = [wintypes.HWND, wintypes.HWND, *[ctypes.c_int] * 4, wintypes.UINT]
user32.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
WindowVisitor = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)


class FlashInfo(ctypes.Structure):
    _fields_ = [("cbSize", wintypes.UINT), ("hwnd", wintypes.HWND), ("dwFlags", wintypes.DWORD),
                ("uCount", wintypes.UINT), ("dwTimeout", wintypes.DWORD)]


class LastInput(ctypes.Structure):
    _fields_ = [("cbSize", wintypes.UINT), ("dwTime", wintypes.DWORD)]


def owner_of(window) -> int:
    pid = wintypes.DWORD()
    user32.GetWindowThreadProcessId(window, ctypes.byref(pid))
    return pid.value


def windows_of(pid: int) -> list:
    found = []

    def visit(window, _):
        if user32.IsWindowVisible(wintypes.HWND(window)) and owner_of(window) == pid:
            found.append(window)
        return True
    if pid:
        user32.EnumWindows(WindowVisitor(visit), 0)
    return found


def bring_to_front(pid: int) -> None:
    for window in windows_of(pid):
        user32.ShowWindow(wintypes.HWND(window), RESTORE)
        # Windows يمنع سرقة التركيز؛ هذا يرفع النافذة فوق غيرها فقط
        for place in (TOPMOST, NOT_TOPMOST):
            user32.SetWindowPos(window, wintypes.HWND(place), 0, 0, 0, 0, KEEP_PLACE)
        user32.SetForegroundWindow(wintypes.HWND(window))
        info = FlashInfo(ctypes.sizeof(FlashInfo), window, FLASH_UNTIL_SEEN, 0, 0)
        user32.FlashWindowEx(ctypes.byref(info))


def idle_seconds() -> float:
    """وقت آخر حركة فقط؛ لا يقرأ ما تكتبه."""
    last = LastInput(ctypes.sizeof(LastInput))
    user32.GetLastInputInfo(ctypes.byref(last))
    now = ctypes.WinDLL("kernel32").GetTickCount() & 0xFFFFFFFF
    return ((now - last.dwTime) & 0xFFFFFFFF) / 1000


def play() -> None:
    try:
        winsound.PlaySound("SystemExclamation", winsound.SND_ALIAS | winsound.SND_ASYNC)
    except RuntimeError:
        winsound.MessageBeep()


def call_user(pid: int) -> None:
    bring_to_front(pid)
    second = 0
    while True:
        if second < CALLS_LOUD or second % REMIND_EVERY == 0:
            play()
        time.sleep(1)
        second += 1
        front = user32.GetForegroundWindow()
        if pid and front and owner_of(front) == pid and idle_seconds() < JUST_NOW:
            return


if __name__ == "__main__":
    call_user(int(sys.argv[1]) if len(sys.argv) > 1 else 0)
