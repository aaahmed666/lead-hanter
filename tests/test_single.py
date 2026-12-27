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
