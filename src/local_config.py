"""تعديلات المستخدم فوق config.yaml، في data/config.local.yaml خارج Git، فلا يتعارض معها أي تحديث.

lists: ما أُضيف إلى كل قائمة عبارات وما حُذف منها. set: أي مفتاح آخر تغيّرت قيمته كلها.
لوحة التحكم تكتب الملف نفسه: dashboard/src/server/localConfig.ts. غيّر الاثنين معًا.
"""
import os
import shutil
import subprocess
from pathlib import Path

import yaml

LISTS = ("search_queries", "keywords", "exclude_keywords", "coverage_topics", "club_keywords",
         "universities")
NAME = "config.local.yaml"
BEFORE = "config-before-split.yaml"


def local_path(config_path: Path) -> Path:
    return config_path.parent / "data" / NAME


def read_local(config_path: Path) -> dict:
    path = local_path(config_path)
    if not path.exists():
        return {}
    local = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    if (not isinstance(local, dict) or not isinstance(local.get("set") or {}, dict)
            or not isinstance(local.get("lists") or {}, dict)
            or not all(isinstance(one, dict) for one in (local.get("lists") or {}).values())):
        raise yaml.YAMLError(f"{NAME} غير صالح")
    return local


def merge(base: dict, local: dict) -> dict:
    merged = {**base, **(local.get("set") or {})}
    for name, change in (local.get("lists") or {}).items():
        removed, phrases = change.get("remove") or [], merged.get(name) or []
        kept = [phrase for phrase in phrases if phrase not in removed]
        merged[name] = kept + [phrase for phrase in change.get("add") or [] if phrase not in kept]
    return merged


def difference(base: dict, wanted: dict) -> dict:
    """ما يعيد wanted عند دمجه فوق base. مفتاح غاب عن wanted يبقى على قيمته الأساسية."""
    lists, values = {}, {}
    for key, value in wanted.items():
        old = base.get(key)
        if value == old:
            continue
        if key in LISTS:
            before, after = old or [], value or []
            change = {"add": [one for one in after if one not in before],
                      "remove": [one for one in before if one not in after]}
            if change["add"] or change["remove"]:
                lists[key] = change
        else:
            values[key] = value
    return {key: part for key, part in (("lists", lists), ("set", values)) if part}


def write_local(config_path: Path, local: dict) -> None:
    path = local_path(config_path)
    if not local:
        path.unlink(missing_ok=True)
        return
    path.parent.mkdir(exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(yaml.safe_dump(local, allow_unicode=True, sort_keys=False, width=1000), encoding="utf-8")
    os.replace(temporary, path)


def split(config_path: Path) -> int:
    """لمن عدّلت لوحته config.yaml قبل هذا الفصل. يحفظ نسخة منه، ثم يعيده كما نزل من Git."""
    done = subprocess.run(["git", "show", f"HEAD:./{config_path.name}"], cwd=config_path.parent, capture_output=True)
    if done.returncode != 0:
        print("لم أجد النسخة الأصلية من config.yaml في Git، فلم يتغير شيء.")
        return 2
    original = yaml.safe_load(done.stdout.decode("utf-8"))
    mine = merge(yaml.safe_load(config_path.read_text(encoding="utf-8")), read_local(config_path))
    local = difference(original, mine)
    result = merge(original, local)
    if any(set(result[key] or []) != set(value or []) if key in LISTS else result[key] != value
           for key, value in mine.items()):
        print("تعذر فصل التعديلات بأمان، فلم يتغير شيء.")
        return 2
    backup = config_path.parent / "data" / BEFORE
    backup.parent.mkdir(exist_ok=True)
    shutil.copyfile(config_path, backup)
    write_local(config_path, local)
    config_path.write_bytes(done.stdout)
    print(f"تم. تعديلاتك في data/{NAME}، ونسخة من الملف القديم في data/{BEFORE}.")
    return 0
