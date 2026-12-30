"""نقل الشغل بين جهازين: كل جهاز هنا مجلد."""
import json
import shutil
import zipfile

import pytest

import main
from src import handoff
from src.config import ROOT, load_config
from src.db import LeadStore
from src.local_config import read_local, write_local
from src.models import Lead

T1, T2 = "2026-12-27T10:00:00.000Z", "2026-12-27T12:00:00.000Z"


class Machine:
    def __init__(self, folder, texts=()):
        self.data, self.config = folder / "data", folder / "config.yaml"
        self.data.mkdir(parents=True)
        shutil.copyfile(ROOT / "config.yaml", self.config)
        if texts:
            self.save(*texts)

    def store(self):
        return LeadStore(self.data / "leads.db", self.data / "leads.csv")

    def save(self, *texts):
        store = self.store()
        store.save_new([Lead("x", text, f"https://x.com/{text}") for text in texts])
        store.close()

    def texts(self):
        store = self.store()
        try:
            return [lead.text for lead in store.all_leads()]
        finally:
            store.close()

    def settings(self, **values):
        (self.data / "settings.json").write_text(json.dumps(values), encoding="utf-8")

    def give(self, at):
        self.settings(auto_search=True, handed_over_at=at)
        assert handoff.run({"step": "export", "at": at}, self.data, self.config) == {"done": True}
        return self.data / "handoff.zip"

    def take(self, bundle):
        shutil.copyfile(bundle, self.data / "incoming.zip")
        return handoff.run({"step": "import"}, self.data, self.config)


@pytest.fixture
def mac(tmp_path):
    return Machine(tmp_path / "mac", ["اول", "ثاني"])


@pytest.fixture
def windows(tmp_path):
    return Machine(tmp_path / "windows")


def test_work_goes_there_and_comes_back(mac, windows):
    (mac.data / "tasks.json").write_text('{"days": []}', encoding="utf-8")
    before = windows.config.read_bytes()
    mac_changes = {"lists": {"keywords": {"add": ["كلمة من الماك"], "remove": []}}, "set": {"min_score": 6}}
    write_local(mac.config, mac_changes)
    assert windows.take(mac.give(T1)) == {"done": True, "leads": 2}
    assert windows.texts() == ["اول", "ثاني"] and windows.config.read_bytes() == before
    assert load_config(windows.config) == load_config(mac.config) and read_local(windows.config) == mac_changes
    assert json.loads((windows.data / "settings.json").read_text()) == {"auto_search": True, "handed_over_at": None}
    assert "ثاني" in (windows.data / "leads.csv").read_text(encoding="utf-8-sig")
    assert (windows.data / "tasks.json").exists()
    windows.save("ثالث")
    assert mac.take(windows.give(T2)) == {"done": True, "leads": 3}
    assert mac.texts()[-1] == "ثالث" and handoff.handed_over_at(mac.data) is None
    assert (mac.data / "before-handoff/leads.db").exists()


def test_no_secret_travels(mac):
    for name in ("team.json", "telegram.session"):
        (mac.data / name).write_text("secret")
    with zipfile.ZipFile(mac.give(T1)) as bundle:
        assert set(bundle.namelist()) == {"manifest.json", "leads.db", "config.yaml", "settings.json"}


def test_a_working_machine_is_never_overwritten(mac, tmp_path):
    bundle = Machine(tmp_path / "other", ["غيره"]).give(T1)
    assert mac.take(bundle) == {"error": "handoff_active"} and mac.texts() == ["اول", "ثاني"]


def test_an_older_file_is_refused(mac, windows):
    first = shutil.copyfile(mac.give(T1), mac.data.parent / "first.zip")
    mac.give(T2)
    assert mac.take(first) == {"error": "handoff_old"}
    assert handoff.handed_over_at(mac.data) == T2
    assert mac.take(mac.data / "handoff.zip")["done"]  # ملف هذا الجهاز نفسه: إلغاء التسليم


@pytest.mark.parametrize("change", ["text", "extra", "no_db", "bad_db", "bad_config", "version"])
def test_a_bad_file_changes_nothing(mac, windows, tmp_path, change):
    good, bad = mac.give(T1), tmp_path / "bad.zip"
    with zipfile.ZipFile(good) as source, zipfile.ZipFile(bad, "w") as target:
        for name in source.namelist():
            body = source.read(name)
            if change == "no_db" and name == "leads.db":
                continue
            if change == "bad_db" and name == "leads.db":
                body = b"not a database, only text that is long enough"
            if change == "bad_config" and name == "config.yaml":
                body = b"keywords: []"
            if change == "version" and name == "manifest.json":
                body = b'{"version": 9, "exported_at": "x"}'
            target.writestr(name, body)
        if change == "extra":
            target.writestr("../evil.py", "x")
    if change == "text":
        bad.write_text("x")
    before = windows.config.read_text(encoding="utf-8")
    assert windows.take(bad) == {"error": "handoff_invalid"}
    assert not (windows.data / "leads.db").exists() and windows.config.read_text(encoding="utf-8") == before


@pytest.mark.parametrize("command", [["--interactive"], ["--listen"], ["--dry-run"]])
def test_the_machine_that_gave_the_work_does_not_search(mac, monkeypatch, command):
    monkeypatch.setattr(main, "DATA_DIR", mac.data)
    monkeypatch.setattr(main, "setup_logging", lambda: None)
    monkeypatch.setattr(main, "run_agents", lambda *_: pytest.fail("searched"))
    mac.give(T1)
    assert main.main(command) == main.HANDED_OVER
