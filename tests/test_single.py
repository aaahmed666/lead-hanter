import os
import subprocess
import sys

from src.config import ROOT
from src.single import only_one

HOLD = "import sys; from pathlib import Path; from src.single import only_one\nwith only_one(Path(sys.argv[1])) as a: print(a, flush=True); sys.stdin.read()"


def test_only_one_process_holds_the_lock(tmp_path):
    lock = tmp_path / "lock"
    other = subprocess.Popen([sys.executable, "-c", HOLD, str(lock)], cwd=ROOT, text=True,
                             stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    assert other.stdout.readline().strip() == "True"
    with only_one(lock) as alone:
        assert not alone
    other.communicate("")
    with only_one(lock) as alone:
        assert alone


def test_help_is_printed_where_the_system_is_not_utf8():
    env = {**os.environ, "PYTHONUTF8": "0", "PYTHONIOENCODING": "cp1252"}
    done = subprocess.run([sys.executable, "main.py", "--help"], cwd=ROOT, env=env, capture_output=True, timeout=30)
    assert done.returncode == 0 and "مشاريع التخرج" in done.stdout.decode("utf-8")
