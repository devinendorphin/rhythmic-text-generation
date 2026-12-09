"""The game's JS stress port must hear a text exactly as `musicality` does.

games/quantize/stress.js re-implements phonology.metrical_stress and
phonology.coverage for the browser, over games/quantize/cmu-stress.txt.
If either drifts from the Python, the text levels stop measuring what the
toolkit measures. Needs Node; skipped without it.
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

NODE_SCRIPT = """
const Q = require(process.argv[1]), fs = require('fs');
const d = Q.parseDict(fs.readFileSync(process.argv[2], 'utf8'));
const ts = JSON.parse(fs.readFileSync(0, 'utf8'));
console.log(JSON.stringify(ts.map(t => ({seq: Q.textStressSequence(t, d), cov: Q.coverage(t, d)}))));
"""

needs = pytest.mark.skipif(
    shutil.which("node") is None or not has_dictionary(), reason="needs node and cmudict"
)


def run_js(texts):
    out = subprocess.run(
        ["node", "-e", NODE_SCRIPT, str(GAME / "stress.js"), str(GAME / "cmu-stress.txt")],
        input=json.dumps(texts), capture_output=True, text=True, check=True,
    )
    return json.loads(out.stdout)


@needs
def test_js_port_matches_python_on_canonical_texts():
    texts = [(ROOT / "examples" / n).read_text() for n in ("tyger.txt", "sonnet18.txt", "prose.txt")]
    for text, r in zip(texts, run_js(texts)):
        assert r["seq"] == text_stress_sequence(text)
        assert r["cov"] == coverage(text)


@needs
def test_js_port_reproduces_the_fallback_pulse():
    (r,) = run_js([JUNK])
    assert r["cov"] == 0.0
    assert r["seq"] == [1, 1, 1] == text_stress_sequence(JUNK)
