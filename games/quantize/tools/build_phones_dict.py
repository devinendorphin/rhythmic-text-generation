"""Build cmu-phones.txt, the pronunciation data Quantize's text levels load.

Uses the same CMUdict entry the `musicality` package uses (the first
pronunciation of each word). One line per word, phones packed one symbol
each, vowels followed by their stress digit:

    tyger<TAB>tF1gH0        (T AY1 G ER0)

The symbol table is mirrored in prosody.js. Run from the repo root:
    python games/quantize/tools/build_phones_dict.py
"""

from pathlib import Path

from musicality.phonology import WORD_RE, _CMU

CONS = dict(B="b", CH="c", D="d", DH="x", F="f", G="g", HH="h", JH="j", K="k", L="l", M="m", N="n",
            NG="q", P="p", R="r", S="s", SH="%", T="t", TH="&", V="v", W="w", Y="y", Z="z", ZH="#")
VOWS = dict(AA="A", AE="B", AH="C", AO="D", AW="E", AY="F", EH="G", ER="H", EY="I", IH="J", IY="K",
            OW="L", OY="M", UH="N", UW="O")
OUT = Path(__file__).resolve().parent.parent / "cmu-phones.txt"


def pack(phones):
    return "".join(VOWS[p[:-1]] + p[-1] if p[-1].isdigit() else CONS[p] for p in phones)


def main() -> None:
    rows = [f"{w}\t{pack(prons[0])}" for w, prons in sorted(_CMU.items())
            if WORD_RE.fullmatch(w) and w == w.lower()]
    OUT.write_text("\n".join(rows) + "\n")
    print(f"{len(rows)} words, {OUT.stat().st_size / 1024:.0f} KB -> {OUT}")


if __name__ == "__main__":
    main()
