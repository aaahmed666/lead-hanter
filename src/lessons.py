"""ملاحظات المستخدم على الطلبات. تقرؤها مهارة saudi-lead-search قبل تعديل البحث والدرجات."""
from pathlib import Path

from .models import Lead, clean, utc_now

HEADER = "# ملاحظات أحمد وعاطف على الطلبات\n\nكل سطر: التاريخ | القرار | الطلب | الملاحظة.\n\n"
MAX_NOTE = 500
MAX_EXCERPT = 160


def _decision(state: dict) -> str:
    if state["feedback"] == "irrelevant":
        return "غلط"
    return {"ignored": "مايستاهلش", "new": "بدون قرار", "reviewed": "بدون قرار"}.get(state["status"], "اترد عليه")


def _cell(text: str) -> str:
    return clean(text).replace("|", "/")


def remember(path: Path, lead: Lead, state: dict, note: str) -> str:
    """يعيد الملاحظة كما حُفظت: بلا أرقام ولا حسابات."""
    kept = _cell(note)[:MAX_NOTE]
    about = f"{lead.id}، {lead.platform}، {lead.service or lead.intent}، {lead.score}/10: {_cell(lead.text)[:MAX_EXCERPT]}"
    path.parent.mkdir(exist_ok=True)
    is_new = not path.exists()
    with path.open("a", encoding="utf-8") as file:
        if is_new:
            file.write(HEADER)
        file.write(f"- {utc_now()[:10]} | {_decision(state)} | {about} | {kept}\n")
    path.chmod(0o600)
    return kept
