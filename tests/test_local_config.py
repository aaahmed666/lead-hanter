"""تعديلات المستخدم خارج Git، فوق الإعدادات الأساسية."""
import subprocess

import pytest
import yaml

from src.config import ROOT, ConfigError, load_config
from src.local_config import BEFORE, difference, local_path, merge, read_local, split, write_local

BASE = {"keywords": ["a", "b"], "min_score": 7}


@pytest.mark.parametrize("wanted, local", [
    ({"keywords": ["a", "b"], "min_score": 7}, {}),
    ({"keywords": ["b", "c"]}, {"lists": {"keywords": {"add": ["c"], "remove": ["a"]}}}),
    ({"min_score": 5}, {"set": {"min_score": 5}}),
    ({"exclude_keywords": ["x"]}, {"lists": {"exclude_keywords": {"add": ["x"], "remove": []}}})])
def test_only_the_difference_is_kept(wanted, local):
    assert difference(BASE, wanted) == local
    assert merge(BASE, local) == {**BASE, **wanted}


def test_an_update_adds_its_phrases_beside_mine():
    local = difference(BASE, {"keywords": ["b", "mine"]})
    assert merge({**BASE, "keywords": ["a", "b", "new"]}, local)["keywords"] == ["b", "new", "mine"]


@pytest.fixture
def folder(tmp_path):
    (tmp_path / "config.yaml").write_bytes((ROOT / "config.yaml").read_bytes())
    return tmp_path


def test_the_tool_reads_both(folder):
    write_local(folder / "config.yaml", {"set": {"min_score": 3}})
    assert load_config(folder / "config.yaml")["min_score"] == 3
    write_local(folder / "config.yaml", {})
    assert load_config(folder / "config.yaml") == load_config()


@pytest.mark.parametrize("text", ["- a", "lists: [a]", "lists: {keywords: [a]}", "set: 1", "a: ["])
def test_a_broken_file_is_named(folder, text):
    path = local_path(folder / "config.yaml")
    path.parent.mkdir()
    path.write_text(text, encoding="utf-8")
    with pytest.raises(ConfigError):
        load_config(folder / "config.yaml")


def test_old_edits_move_out_of_the_tracked_file(folder):
    def git(*args):
        subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false",
                        "-c", "core.autocrlf=false", *args], cwd=folder, check=True, capture_output=True)
    path = folder / "config.yaml"
    git("init")
    git("add", "config.yaml")
    git("commit", "-m", "a")
    original = path.read_bytes()
    edited = {**load_config(path), "min_score": 4}
    edited["keywords"] = [*edited["keywords"][1:], "كلمتي"]
    path.write_text(yaml.safe_dump(edited, allow_unicode=True), encoding="utf-8")
    assert split(path) == 0
    assert path.read_bytes() == original and load_config(path) == edited
    assert set(read_local(path)) == {"lists", "set"} and (folder / "data" / BEFORE).exists()
