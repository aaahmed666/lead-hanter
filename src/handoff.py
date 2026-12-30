"""نقل الشغل بين جهازين: ملف واحد فيه الطلبات والإعدادات، بلا مفاتيح ولا جلسة تيليجرام.

الجهاز الذي سلّم يتوقف عن البحث حتى يستلم من جديد، فلا يعمل جهازان معًا.
"""
import json
import os
import shutil
import sqlite3
import tempfile
import zipfile
from contextlib import closing
from pathlib import Path

import yaml

from .config import ConfigError, load_config
from .db import LeadStore
from .local_config import NAME, difference, local_path, write_local

VERSION = 1
BUNDLE = "handoff.zip"
INCOMING = "incoming.zip"
BACKUP = "before-handoff"
DB, CONFIG, SETTINGS, MANIFEST = "leads.db", "config.yaml", "settings.json", "manifest.json"
OPTIONAL = ("tasks.json", "groups.md", "lessons.md")
MAX_BYTES = 300_000_000


class HandoffError(Exception):
    """code يصل إلى لوحة التحكم كما هو، وله ترجمة هناك."""


def _json(path: Path) -> dict:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def handed_over_at(data: Path) -> str | None:
    """وقت تسليم هذا الجهاز لغيره، أو None إذا كان هو من يعمل."""
    return _json(data / SETTINGS).get("handed_over_at")


def _copy_db(source: Path, target: Path) -> None:
    """نسخة كاملة حتى لو كان الملفان مفتوحين في مكان آخر."""
    with closing(sqlite3.connect(source)) as one, closing(sqlite3.connect(target, timeout=15)) as two:
        one.backup(two)


def export(data: Path, config_path: Path, at: str) -> dict:
    with tempfile.TemporaryDirectory(dir=data) as folder:
        if (data / DB).exists():
            _copy_db(data / DB, Path(folder, DB))
        else:
            LeadStore(Path(folder, DB), Path(folder, "leads.csv")).close()
        unfinished = Path(folder, BUNDLE)
        with zipfile.ZipFile(unfinished, "w", zipfile.ZIP_DEFLATED) as bundle:
            bundle.writestr(MANIFEST, json.dumps({"version": VERSION, "exported_at": at}))
            bundle.write(Path(folder, DB), DB)
            # الإعدادات كما تعمل هنا، بعد التعديلات. الجهاز الآخر يحفظ ما يختلف عن ملفه الأساسي فقط
            bundle.writestr(CONFIG, yaml.safe_dump(load_config(config_path), allow_unicode=True, sort_keys=False))
            for name in (SETTINGS, *OPTIONAL):
                if (data / name).exists():
                    bundle.write(data / name, name)
        os.replace(unfinished, data / BUNDLE)
    return {"done": True}


def _unpack(bundle_path: Path, folder: Path) -> dict:
    """يكتب الملفات المعروفة بأسمائها فقط، فلا يخرج شيء من المجلد."""
    try:
        with zipfile.ZipFile(bundle_path) as bundle:
            names = set(bundle.namelist())
            known = {MANIFEST, DB, CONFIG, SETTINGS, *OPTIONAL}
            if not {MANIFEST, DB, CONFIG} <= names <= known or sum(i.file_size for i in bundle.infolist()) > MAX_BYTES:
                raise HandoffError("handoff_invalid")
            for name in names:
                (folder / name).write_bytes(bundle.read(name))
        with closing(sqlite3.connect(folder / DB)) as db:
            healthy = db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
            db.execute("SELECT id FROM leads LIMIT 1")
        load_config(folder / CONFIG)
    except (OSError, zipfile.BadZipFile, sqlite3.Error, ConfigError) as exc:
        raise HandoffError("handoff_invalid") from exc
    manifest = _json(folder / MANIFEST)
    if not healthy or manifest.get("version") != VERSION or not isinstance(manifest.get("exported_at"), str):
        raise HandoffError("handoff_invalid")
    return manifest


def _count(db_path: Path) -> int:
    if not db_path.exists():
        return 0
    with closing(sqlite3.connect(db_path)) as db:
        return db.execute("SELECT COUNT(*) FROM leads").fetchone()[0]


def _keep_old(data: Path, config_path: Path) -> None:
    folder = data / BACKUP
    folder.mkdir(exist_ok=True)
    if (data / DB).exists():
        _copy_db(data / DB, folder / DB)
    shutil.copyfile(config_path, folder / CONFIG)
    (folder / NAME).unlink(missing_ok=True)
    if local_path(config_path).exists():
        shutil.copyfile(local_path(config_path), folder / NAME)
    for name in (SETTINGS, *OPTIONAL):
        if (data / name).exists():
            shutil.copyfile(data / name, folder / name)


def receive(data: Path, config_path: Path) -> dict:
    """يستبدل ما هنا بما في الملف، بعد نسخة احتياطية. لا يقبل ملفًا أقدم من آخر تسليم."""
    given = handed_over_at(data)
    if not given and _count(data / DB):
        raise HandoffError("handoff_active")
    with tempfile.TemporaryDirectory(dir=data) as name:
        folder = Path(name)
        manifest = _unpack(data / INCOMING, folder)
        if given and manifest["exported_at"] < given:
            raise HandoffError("handoff_old")
        _keep_old(data, config_path)
        _copy_db(folder / DB, data / DB)
        store = LeadStore(data / DB, data / "leads.csv")  # يضيف الأعمدة الناقصة إن كان الملف من إصدار أقدم
        try:
            store.rewrite_csv()
        finally:
            store.close()
        base = yaml.safe_load(config_path.read_text(encoding="utf-8"))
        write_local(config_path, difference(base, load_config(folder / CONFIG)))
        for one in OPTIONAL:
            if (folder / one).exists():
                os.replace(folder / one, data / one)
        # آخرها: حتى هنا يبقى الجهاز متوقفًا إذا فشلت خطوة
        settings = {**_json(folder / SETTINGS), "handed_over_at": None}
        (folder / SETTINGS).write_text(json.dumps(settings, indent=2), encoding="utf-8")
        os.replace(folder / SETTINGS, data / SETTINGS)
    return {"done": True, "leads": _count(data / DB)}


def run(request: dict, data: Path, config_path: Path) -> dict:
    data.mkdir(exist_ok=True)
    try:
        if request.get("step") == "export":
            return export(data, config_path, str(request.get("at")))
        return receive(data, config_path)
    except HandoffError as exc:
        return {"error": str(exc)}
