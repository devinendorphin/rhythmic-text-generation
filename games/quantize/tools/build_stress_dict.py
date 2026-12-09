"""Build cmu-stress.txt, the pronunciation data Quantize's text levels load.

Uses the same CMUdict entry the `musicality` package uses (the first
pronunciation of each word) and keeps only the per-syllable stress digits.
Words are grouped by pattern, one line per pattern:

    10<TAB>tyger burning forests ...

Run from the repo root:  python games/quantize/tools/build_stress_dict.py
"""

from collections import defaultdict
from pathlib import Path

from musicality.phonology import WORD_RE, _CMU

OUT = Path(__file__).resolve().parent.parent / "cmu-stress.txt"


def main() -> None:
    groups: dict[str, list[str]] = defaultdict(list)
    for word, prons in _CMU.items():
        if not WORD_RE.fullmatch(word) or word != word.lower():
            continue
        digits = "".join(p[-1] for p in prons[0] if p[-1].isdigit())
        if digits:
            groups[digits].append(word)
    lines = [f"{pat}\t{' '.join(sorted(ws))}" for pat, ws in sorted(groups.items(), key=lambda kv: -len(kv[1]))]
    OUT.write_text("\n".join(lines) + "\n")
    print(f"{sum(len(v) for v in groups.values())} words, {len(groups)} patterns, {OUT.stat().st_size / 1024:.0f} KB -> {OUT}")


if __name__ == "__main__":
    main()
