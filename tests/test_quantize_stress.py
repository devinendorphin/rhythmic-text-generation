"""Quantize's browser prosody must agree with `musicality`, and its predicted
durations must show the effects the duration model is built from.

games/quantize/prosody.js re-implements phonology.metrical_stress and
phonology.coverage over games/quantize/cmu-phones.txt, and adds a Klatt-style
duration model. If the stress port drifts from the Python, the text levels
stop measuring what the toolkit measures. Needs Node; skipped without it.
"""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from musicality.phonology import coverage, has_dictionary, text_stress_sequence

ROOT = Path(__file__).resolve().parents[1]
GAME = ROOT / "games" / "quantize"
JUNK = "ptrfw rpdl hdgnf"  # CLAUDE.md's disconfirming case: pure fallback

NODE = """
const Q = require(process.argv[1]), fs = require('fs');
const d = Q.parseDict(fs.readFileSync(process.argv[2], 'utf8'));
const req = JSON.parse(fs.readFileSync(0, 'utf8'));
const out = {};
out.stress = req.texts.map(t => ({seq: Q.textStressSequence(t, d), cov: Q.coverage(t, d)}));
out.lines = req.lines.map(t => Q.levelLines(t, d, 14).map(l => ({
  words: l.words.map(w => w.w),
  syls: l.timing.syls.map(y => ({wi: y.wi, onset: y.onset, dur: y.dur, vowel: y.vowel})),
  speech: l.timing.speech})));
console.log(JSON.stringify(out));
"""

needs = pytest.mark.skipif(
    shutil.which("node") is None or not has_dictionary(), reason="needs node and cmudict"
)


def run_js(texts=(), lines=()):
    out = subprocess.run(
        ["node", "-e", NODE, str(GAME / "prosody.js"), str(GAME / "cmu-phones.txt")],
        input=json.dumps({"texts": list(texts), "lines": list(lines)}),
        capture_output=True, text=True, check=True,
    )
    return json.loads(out.stdout)


def vowel(lines_result, line=0, syl=0):
    return lines_result[line][0]["syls"][syl]["vowel"]


@needs
def test_js_port_matches_python_on_canonical_texts():
    texts = [(ROOT / "examples" / n).read_text() for n in ("tyger.txt", "sonnet18.txt", "prose.txt")]
    for text, r in zip(texts, run_js(texts)["stress"]):
        assert r["seq"] == text_stress_sequence(text)
        assert r["cov"] == coverage(text)


@needs
def test_js_port_reproduces_the_fallback_pulse():
    (r,) = run_js([JUNK])["stress"]
    assert r["cov"] == 0.0
    assert r["seq"] == [1, 1, 1] == text_stress_sequence(JUNK)


@needs
def test_vowels_are_longer_before_voiced_consonants():
    # bead > beat, and the voiced-fricative effect is the largest (Klatt rule 9)
    r = run_js(lines=["bead", "beat", "bees", "beef"])["lines"]
    bead, beat, bees, beef = (vowel(r, i) for i in range(4))
    assert bead > beat
    assert bees > bead
    assert beef > beat  # voiceless fricative: no shortening, voiceless plosive: shortened


@needs
def test_phrase_final_lengthening_and_polysyllabic_shortening():
    r = run_js(lines=["bright day", "day bright", "speed", "speedy"])["lines"]
    (bright_medial, day_final), (day_medial, bright_final) = (
        [y["vowel"] for y in r[i][0]["syls"]] for i in (0, 1))
    assert bright_final > bright_medial
    assert day_final > day_medial
    assert vowel(r, 2) > vowel(r, 3)  # speed's vowel outlasts speedy's first vowel


@needs
def test_stressed_vowels_outlast_unstressed_ones():
    # Vowel durations, not onset-to-onset spans: a span also contains the next
    # syllable's onset consonants ("is" + the y of "yellow").
    (line,) = run_js(lines=["a banana is yellow"])["lines"][0]
    v = [y["vowel"] for y in line["syls"]]
    # a ba NA na is YEL low
    assert v[2] > v[1] and v[2] > v[3]
    assert v[5] > v[4]


@needs
def test_predicted_speaking_rate_is_plausible():
    # Read English runs roughly 3-7 syllables per second; a duration model
    # outside that band is broken, not merely imprecise.
    text = (ROOT / "examples" / "prose.txt").read_text()
    lines = run_js(lines=[text])["lines"][0]
    syl = sum(len(l["syls"]) for l in lines)
    secs = sum(l["speech"] for l in lines) / 1000
    assert 3 <= syl / secs <= 7


@needs
def test_syllable_onsets_increase_and_durations_are_positive():
    lines = run_js(lines=[(ROOT / "examples" / "tyger.txt").read_text(), JUNK])["lines"]
    for text_lines in lines:
        for l in text_lines:
            onsets = [y["onset"] for y in l["syls"]]
            assert onsets == sorted(onsets) and len(set(onsets)) == len(onsets)
            assert all(y["dur"] > 0 and y["vowel"] > 0 for y in l["syls"])
