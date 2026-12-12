#!/usr/bin/env python3
"""Import pinned, hash-checked public GSM8K / ARC training examples.

Standard library only; run from any directory. The default command fetches exact
commit URLs, verifies every source hash, then writes the two game data files and
unaltered upstream licenses. --check compares without changing project files.

Examples:
  python3 scripts/import-reasoning-levels.py
  python3 scripts/import-reasoning-levels.py --check
  python3 scripts/import-reasoning-levels.py --check --offline
  python3 scripts/import-reasoning-levels.py --check \
    --gsm8k-repo /path/to/grade-school-math --arc-repo /path/to/ARC-AGI

SOURCES.json is the source lock. Cached/local bytes must match its SHA-256 hashes;
the importer never silently updates a pin or trusts a mutable branch name.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import tempfile
import urllib.error
import urllib.request
from decimal import Decimal, InvalidOperation
from pathlib import Path


PROJECT = Path(__file__).resolve().parents[1]
DATA_DIR = PROJECT / "src" / "trials" / "data"
LOCK_PATH = DATA_DIR / "SOURCES.json"

# These are translations/additions only. Original text and answers are always
# read from the upstream JSONL after its complete file hash has been checked.
GSM_TRANSLATIONS = {
    0: {
        "titleZh": "货账台",
        "questionZh": "娜塔莉娅在四月向她的48位朋友卖了发夹，五月卖出的发夹数量是四月的一半。四月和五月，她总共卖出了多少个发夹？",
        "solutionZh": "五月卖出的发夹数为48÷2＝24个。\n四月和五月一共卖出48＋24＝72个发夹。",
        "unitZh": "个发夹",
    },
    1: {
        "titleZh": "计时台",
        "questionZh": "温照看孩子的报酬是每小时12美元。昨天她只照看了50分钟。她赚了多少钱？",
        "solutionZh": "每分钟的报酬为12÷60＝0.2美元。\n工作50分钟，报酬为0.2×50＝10美元。",
        "unitZh": "美元",
    },
    2: {
        "titleZh": "储金台",
        "questionZh": "贝蒂正在攒钱买一个100美元的新钱包。她现在只有所需金额的一半。父母决定为此给她15美元，祖父母给她的金额是父母的两倍。贝蒂还需要多少钱才能买到这个钱包？",
        "solutionZh": "贝蒂原来有100÷2＝50美元。\n祖父母给她15×2＝30美元。\n她还需要100－50－30－15＝5美元。",
        "unitZh": "美元",
    },
}

ARC_TITLES = {
    "0d3d703e": "阵列台·一",
    "3c9b0459": "阵列台·二",
    "5582e5ca": "阵列台·三",
}
ARC_INSTRUCTIONS = "观察示例中的输入与输出，找出它们共有的关系，并为待解输入填出对应输出。每个格子和网格尺寸都必须正确。"


def sha256(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def source_url(source: dict, path: str, *, raw: bool = False) -> str:
    repository = source["repository"]
    commit = source["commit"]
    if not re.fullmatch(r"[0-9a-f]{40}", commit):
        raise ValueError("Source commit must be a complete Git commit hash")
    if not repository.startswith("https://github.com/"):
        raise ValueError("Source repository must be an official HTTPS GitHub URL")
    if raw:
        return f"https://raw.githubusercontent.com/{repository.removeprefix('https://github.com/')}/{commit}/{path}"
    return f"{repository}/blob/{commit}/{path}"


def read_source(source: dict, path: str, expected: str, args, repo: Path | None) -> bytes:
    cache_path = args.cache_dir / expected
    if repo is not None:
        raw = (repo / path).read_bytes()
    elif cache_path.exists():
        raw = cache_path.read_bytes()
    elif args.offline:
        raise ValueError(f"Missing cached source in offline mode: {path}")
    else:
        request = urllib.request.Request(
            source_url(source, path, raw=True),
            headers={"User-Agent": "unfold-history-reasoning-importer/1"},
        )
        with urllib.request.urlopen(request, timeout=30) as response:
            raw = response.read()
    actual = sha256(raw)
    if actual != expected:
        raise ValueError(f"SHA-256 mismatch for {path}: expected {expected}, got {actual}")
    # Cache only downloaded sources; local mirrors may be used completely offline.
    if repo is None and not cache_path.exists():
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        cache_path.write_bytes(raw)
    return raw


def common(source: dict) -> dict:
    return {
        "schemaVersion": 1,
        "dataset": source["dataset"],
        "split": source["split"],
        "source": {
            "repository": source["repository"],
            "commit": source["commit"],
            "license": source["license"],
            "licenseUrl": source_url(source, source["licensePath"]),
            "licenseLocalPath": source["licenseLocalPath"],
            "licenseSha256": source["licenseSha256"],
            "attribution": source["attribution"],
            "paper": source["paper"],
        },
        "usageNotice": "精选公开训练题的游戏化练习，不是完整基准评测，也不是未见题成绩。",
        "translationNotice": "中文题文与解答为本项目翻译，非官方译文；装置标题与操作说明为本项目新增。",
        "levels": [],
    }


def numeric_answer(solution: str) -> str:
    # The upstream GSM8K convention is a final '#### <number>' line.
    marker = re.search(r"^####\s+([^\r\n]+)\s*$", solution, flags=re.MULTILINE)
    if marker is None:
        raise ValueError("GSM8K answer is missing its official #### marker")
    token = marker.group(1).strip().replace(",", "")
    try:
        value = Decimal(token)
    except InvalidOperation as error:
        raise ValueError(f"Non-numeric GSM8K answer: {token!r}") from error
    if not value.is_finite():
        raise ValueError("GSM8K answer must be finite")
    return format(value, "f")


def import_gsm(source: dict, args) -> dict:
    result = common(source)
    for entry in source["files"]:
        raw = read_source(source, entry["path"], entry["sha256"], args, args.gsm8k_repo)
        rows = raw.splitlines()
        for index in entry["rowIndices"]:
            row = json.loads(rows[index])
            if set(row) != {"question", "answer"} or not all(isinstance(v, str) for v in row.values()):
                raise ValueError(f"Unexpected GSM8K row schema at {index}")
            result["levels"].append({
                "id": f"gsm8k-train-{index:04d}",
                "sourceId": f"train:{index}",
                "source": {
                    "path": entry["path"],
                    "url": f"{source_url(source, entry['path'])}#L{index + 1}",
                    "rawUrl": source_url(source, entry["path"], raw=True),
                    "sha256": entry["sha256"],
                    "recordSha256": sha256(rows[index]),
                    "line": index + 1,
                    "rowIndex": index,
                },
                **GSM_TRANSLATIONS[index],
                "question": row["question"],
                "solution": row["answer"],
                "answer": numeric_answer(row["answer"]),
            })
    if len(result["levels"]) != 3:
        raise ValueError("Expected exactly three selected GSM8K levels")
    return result


def validate_arc(task: dict, task_id: str) -> None:
    if set(task) != {"train", "test"} or not task["train"] or len(task["test"]) != 1:
        raise ValueError(f"{task_id}: expected demonstrations and exactly one test pair")
    for pair in task["train"] + task["test"]:
        if set(pair) != {"input", "output"}:
            raise ValueError(f"{task_id}: incomplete upstream pair")
        for grid in pair.values():
            if not isinstance(grid, list) or not 1 <= len(grid) <= 8:
                raise ValueError(f"{task_id}: grid height outside 1..8")
            if not isinstance(grid[0], list) or not 1 <= len(grid[0]) <= 8:
                raise ValueError(f"{task_id}: grid width outside 1..8")
            if any(not isinstance(row, list) or len(row) != len(grid[0]) for row in grid):
                raise ValueError(f"{task_id}: non-rectangular grid")
            if any(type(cell) is not int or not 0 <= cell <= 9 for row in grid for cell in row):
                raise ValueError(f"{task_id}: invalid ARC symbol")


def import_arc(source: dict, args) -> dict:
    result = common(source)
    for entry in source["files"]:
        raw = read_source(source, entry["path"], entry["sha256"], args, args.arc_repo)
        task_id = Path(entry["path"]).stem
        task = json.loads(raw)
        validate_arc(task, task_id)
        result["levels"].append({
            "id": f"arc-{task_id}",
            "sourceId": task_id,
            "source": {
                "path": entry["path"],
                "url": source_url(source, entry["path"]),
                "rawUrl": source_url(source, entry["path"], raw=True),
                "sha256": entry["sha256"],
            },
            "titleZh": ARC_TITLES[task_id],
            "instructionsZh": ARC_INSTRUCTIONS,
            "train": task["train"],
            "test": task["test"],
        })
    if len(result["levels"]) != 3:
        raise ValueError("Expected exactly three selected ARC levels")
    return result


def json_bytes(value: dict) -> bytes:
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--check", action="store_true", help="Verify generated files without changing project files")
    parser.add_argument("--offline", action="store_true", help="Use only cache or explicitly supplied source repositories")
    parser.add_argument("--cache-dir", type=Path, default=Path(tempfile.gettempdir()) / "unfold-history-reasoning-sources-v1")
    parser.add_argument("--gsm8k-repo", type=Path, help="Read hash-checked files from a local official GSM8K checkout")
    parser.add_argument("--arc-repo", type=Path, help="Read hash-checked files from a local official ARC checkout")
    args = parser.parse_args()
    lock = json.loads(LOCK_PATH.read_text(encoding="utf-8"))
    gsm = lock["sources"]["gsm8k"]
    arc = lock["sources"]["arc"]
    # Collect and validate all inputs before writing any project file.
    products = {
        DATA_DIR / "gsm8k.json": json_bytes(import_gsm(gsm, args)),
        DATA_DIR / "arc.json": json_bytes(import_arc(arc, args)),
    }
    for source, repo in ((gsm, args.gsm8k_repo), (arc, args.arc_repo)):
        products[DATA_DIR / source["licenseLocalPath"]] = read_source(
            source, source["licensePath"], source["licenseSha256"], args, repo,
        )
    for path, expected in products.items():
        if args.check:
            if not path.exists() or path.read_bytes() != expected:
                raise ValueError(f"Generated file differs: {path.relative_to(PROJECT)}; rerun importer without --check")
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(expected)
        print(f"{'verified' if args.check else 'wrote'} {path.relative_to(PROJECT)}  sha256={sha256(expected)}")
    print("6 public training levels; source bytes, official answers, grids, and licenses verified.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, IndexError, KeyError, urllib.error.URLError) as error:
        print(f"Import failed: {error}", file=sys.stderr)
        sys.exit(1)
