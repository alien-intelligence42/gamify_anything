"""Rebuild the offline story fonts from local, unmodified Google Fonts files."""
from argparse import ArgumentParser
from pathlib import Path
import re

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont


SRC = Path(__file__).resolve().parents[1] / "src"
TITLES = (
    "开卷 鸿门宴 闯帐 项庄舞剑 樊哙闯帐 归途 此迫矣。再进一步。"
    "脱身归汉 险渡一夜 困于鸿门 退潮之前 陆地在前面。"
    "张良 项羽 樊哙 卫士"
)


def write_subset(source, name, text):
    chars = set(re.findall(r"[\u3000-\u9fff\uff01-\uff65·—…]", text))
    font = TTFont(source, recalcTimestamp=False)
    missing = chars.difference(map(chr, font.getBestCmap()))
    if missing:
        raise ValueError(f"{name} lacks {''.join(sorted(missing))}")
    options = subset.Options()
    options.hinting = False
    builder = subset.Subsetter(options=options)
    builder.populate(text="".join(sorted(chars)))
    builder.subset(font)
    if name == "Song":
        font = instantiateVariableFont(font, {"wght": 525})
    font.flavor = "woff2"
    font.save(SRC / "ui" / "fonts" / f"{name}.woff2")
    print(f"{name} · {len(chars)} characters")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("xing", type=Path)
    parser.add_argument("song", type=Path)
    args = parser.parse_args()
    files = [SRC / path for path in (
        "main.js", "ui/ui.js", "ui/ui.css", "actors/cast.js", "trials/escape.js",
    )]
    for folder in ("story", "game"):
        files.extend((SRC / folder).glob("*.js"))
    write_subset(args.xing, "Xing", TITLES)
    write_subset(args.song, "Song", TITLES + "".join(f.read_text(encoding="utf-8") for f in files))
