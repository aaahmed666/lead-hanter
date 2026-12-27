"""طلبات HTTP مع إعادة محاولة. الأخطاء لا تتضمن الرابط لأنه قد يحتوي توكن."""
import time

import requests

RETRIES = 3
TIMEOUT = 10


class RequestFailed(Exception):
    def __init__(self, status: int | None, reason: str):
        super().__init__(f"HTTP {status}: {reason}" if status else reason)
        self.status = status
        self.reason = reason


def _reason(response: requests.Response) -> str:
    try:
        body = response.json()
    except ValueError:
        return response.reason or "unknown"
    error = body.get("error") if isinstance(body, dict) else None
    if isinstance(error, dict):
        details = error.get("errors") or [{}]
        return details[0].get("reason") or error.get("message") or "unknown"
    return str(body.get("description", "unknown")) if isinstance(body, dict) else "unknown"


def request_json(method: str, url: str, *, timeout: float = TIMEOUT, **kwargs) -> dict:
    """3 إعادات بعد المحاولة الأولى بانتظار 1 ثم 2 ثم 4 ثوان، للأخطاء المؤقتة فقط."""
    failure = RequestFailed(None, "no attempt")
    for attempt in range(RETRIES + 1):
        if attempt:
            time.sleep(2 ** (attempt - 1))
        try:
            response = requests.request(method, url, timeout=timeout, **kwargs)
            if response.ok:
                return response.json()
        except (requests.RequestException, ValueError) as exc:
            failure = RequestFailed(None, type(exc).__name__)
            continue
        failure = RequestFailed(response.status_code, _reason(response))
        if response.status_code != 429 and response.status_code < 500:
            break
    raise failure
