/* Quantize text levels: a line-for-line port of musicality/phonology.py's
   stress rules, so the game hears a text the way the toolkit measures it.
   Parity with the Python is checked by tests/test_quantize_stress.py.
   ES5 syntax on purpose: this file must run on old phone browsers. */
(function (root) {
  'use strict';
  var WORD_RE = /[A-Za-z]+(?:'[A-Za-z]+)*/g;
  var FW = {};
  ("a an the and but or nor for so yet as if of at by in on to up " +
   "is am are was be been do did does has had have will would shall should " +
   "can could may might must it its he him his she her we us our they them " +
   "their you your i me my this that than then when while who whom whose " +
   "with from into onto out off not no o'er 'tis").split(/\s+/).forEach(function (w) { FW[w] = 1; });

  /* cmu-stress.txt: one line per stress pattern, "10<TAB>word word ..." */
  function parseDict(txt) {
    var m = new Map();
    txt.split('\n').forEach(function (ln) {
      var i = ln.indexOf('\t');
      if (i < 0) return;
      var pat = ln.slice(0, i);
      ln.slice(i + 1).split(' ').forEach(function (w) { if (w) m.set(w, pat); });
    });
    return m;
  }

  /* Vowel-group count with a silent-e correction. Used only for OOV words. */
  function heuristicSyllables(word) {
    var w = word.toLowerCase(), g = w.match(/[aeiouy]+/g), n = g ? g.length : 0;
    if (n > 1 && /e$/.test(w) && !/(le|ee|ye)$/.test(w)) n--;
    return Math.max(n, 1);
  }

  /* 1 primary, 2 secondary, 0 none. OOV: alternating 1-0 guess. */
  function stressDigits(word, dict) {
    var p = dict && dict.get(word.toLowerCase());
    if (p) return p.split('').map(Number);
    var n = heuristicSyllables(word), out = [];
    for (var i = 0; i < n; i++) out.push(i % 2 === 0 ? 1 : 0);
    return out;
  }

  /* Binary beat/offbeat; monosyllabic function words demoted. */
  function metricalStress(word, dict) {
    var d = stressDigits(word, dict);
    if (d.length === 1 && FW[word.toLowerCase()]) return [0];
    return d.map(function (x) { return x === 1 || x === 2 ? 1 : 0; });
  }

  function words(text) {
    return (text.match(WORD_RE) || []).map(function (w) { return w.toLowerCase(); });
  }

  function textStressSequence(text, dict) {
    var seq = [];
    words(text).forEach(function (w) { seq.push.apply(seq, metricalStress(w, dict)); });
    return seq;
  }

  /* Share of tokens in this text found in CMUdict; null if no words. */
  function coverage(text, dict) {
    var ws = words(text);
    if (!ws.length) return null;
    var k = 0;
    ws.forEach(function (w) { if (dict.has(w)) k++; });
    return Math.round(k / ws.length * 1e4) / 1e4;
  }

  /* Split a text into playable lines. Verse lines stay whole; a line longer
     than maxSyl (prose) breaks after clause punctuation, or hard at maxSyl. */
  function levelLines(text, dict, maxSyl) {
    var out = [];
    text.split(/\r?\n/).forEach(function (raw) {
      var re = /([A-Za-z]+(?:'[A-Za-z]+)*)([^A-Za-z]*)/g, mt, toks = [], total = 0;
      while ((mt = re.exec(raw))) {
        var w = mt[1], d = stressDigits(w, dict);
        toks.push({w: w, show: w + mt[2].replace(/\s+/g, ''), d: d, m: metricalStress(w, dict),
          oov: !dict.has(w.toLowerCase()), punct: /[,;:.!?]/.test(mt[2])});
        total += d.length;
      }
      var cur = [], syl = 0;
      toks.forEach(function (t) {
        cur.push(t); syl += t.d.length;
        if (total > maxSyl && (syl >= maxSyl || (t.punct && syl >= 5))) { out.push(cur); cur = []; syl = 0; }
      });
      if (cur.length) out.push(cur);
    });
    return out.map(function (ws) {
      return {words: ws, text: ws.map(function (t) { return t.show; }).join(' ')};
    });
  }

  var api = {parseDict: parseDict, heuristicSyllables: heuristicSyllables, stressDigits: stressDigits,
    metricalStress: metricalStress, words: words, textStressSequence: textStressSequence,
    coverage: coverage, levelLines: levelLines};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QStress = api;
})(this);
