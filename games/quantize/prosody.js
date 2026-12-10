/* Quantize text levels: stress and predicted duration.

   Stress is a line-for-line port of musicality/phonology.py, so the game hears
   a text the way the toolkit measures it (parity: tests/test_quantize_stress.py).

   Duration is a rule model after Klatt (1979), "Synthesis by rule of segmental
   durations in English sentences": each phoneme has an inherent and a minimum
   duration, and context rules scale the compressible part. These are PREDICTED
   durations of a text-to-speech model, not measurements of anyone's speech.
   Table values and rule constants are reproduced from memory of the published
   model; check them against the source before citing numbers.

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

  /* cmu-phones.txt packs each phone into one symbol; vowels carry a stress digit. */
  var VOW = {A: 'AA', B: 'AE', C: 'AH', D: 'AO', E: 'AW', F: 'AY', G: 'EH', H: 'ER', I: 'EY', J: 'IH', K: 'IY', L: 'OW', M: 'OY', N: 'UH', O: 'UW'};
  var CON = {b: 'B', c: 'CH', d: 'D', x: 'DH', f: 'F', g: 'G', h: 'HH', j: 'JH', k: 'K', l: 'L', m: 'M', n: 'N', q: 'NG',
    p: 'P', r: 'R', s: 'S', '%': 'SH', t: 'T', '&': 'TH', v: 'V', w: 'W', y: 'Y', z: 'Z', '#': 'ZH'};

  function parseDict(txt) {
    var m = new Map();
    txt.split('\n').forEach(function (ln) {
      var i = ln.indexOf('\t');
      if (i > 0) m.set(ln.slice(0, i), ln.slice(i + 1));
    });
    return m;
  }

  /* [{p: 'AY', s: 1}, {p: 'G', s: -1}, ...] or null when out of vocabulary */
  function phones(word, dict) {
    var c = dict && dict.get(word.toLowerCase());
    if (c === undefined || c === null) return null;
    var out = [];
    for (var i = 0; i < c.length; i++) {
      var ch = c.charAt(i);
      if (VOW[ch]) { out.push({p: VOW[ch], s: +c.charAt(i + 1)}); i++; } else out.push({p: CON[ch], s: -1});
    }
    return out;
  }

  /* Vowel-group count with a silent-e correction. Used only for OOV words. */
  function heuristicSyllables(word) {
    var w = word.toLowerCase(), g = w.match(/[aeiouy]+/g), n = g ? g.length : 0;
    if (n > 1 && /e$/.test(w) && !/(le|ee|ye)$/.test(w)) n--;
    return Math.max(n, 1);
  }

  /* 1 primary, 2 secondary, 0 none. OOV: alternating 1-0 guess. */
  function stressDigits(word, dict) {
    var c = dict && dict.get(word.toLowerCase());
    if (c !== undefined && c !== null) return (c.match(/[0-2]/g) || []).map(Number);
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

  /* ---------- predicted duration (Klatt 1979 rule model) ---------- */
  // [inherent, minimum] in ms. AX = reduced AH (CMUdict AH0).
  var KL = {AA: [240, 100], AE: [230, 80], AH: [140, 60], AX: [120, 55], AO: [240, 130], AW: [260, 100], AY: [250, 150],
    EH: [150, 70], ER: [180, 80], EY: [190, 100], IH: [135, 40], IY: [155, 55], OW: [220, 80], OY: [280, 150], UH: [160, 60], UW: [210, 70],
    B: [85, 60], CH: [70, 50], D: [75, 50], DH: [50, 30], F: [100, 80], G: [80, 60], HH: [80, 20], JH: [70, 50], K: [80, 60],
    L: [80, 40], M: [70, 60], N: [60, 50], NG: [95, 45], P: [90, 50], R: [80, 30], S: [105, 60], SH: [105, 80], T: [75, 50],
    TH: [90, 60], V: [60, 40], W: [80, 60], Y: [80, 40], Z: [75, 40], ZH: [70, 40]};
  var VLPLOS = {P: 1, T: 1, K: 1, CH: 1}, VDPLOS = {B: 1, D: 1, G: 1, JH: 1}, VDFRIC = {V: 1, DH: 1, Z: 1, ZH: 1},
    NASAL = {M: 1, N: 1, NG: 1}, LIQGL = {L: 1, R: 1, W: 1, Y: 1};
  var PAUSE = 200; // Klatt rule 1: pause at a clause boundary (each level line is one clause)

  function legalOnset2(a, b) {
    return ({P: 1, B: 1, T: 1, D: 1, K: 1, G: 1, F: 1, TH: 1, SH: 1}[a] && {R: 1, L: 1, W: 1}[b] && !((a === 'T' || a === 'D') && b === 'L')) ||
      (a === 'S' && {P: 1, T: 1, K: 1, M: 1, N: 1, L: 1, W: 1, F: 1}[b]);
  }
  function fallbackPhones(word) { // OOV: one generic CV syllable per guessed syllable
    var out = [];
    for (var i = 0; i < heuristicSyllables(word); i++) { out.push({p: 'T', s: -1}); out.push({p: 'AH', s: i % 2 === 0 ? 1 : 0}); }
    return out;
  }

  /* toks: [{w, m}] (one line = one phrase and clause). Returns predicted
     segment durations rolled up per syllable: onset = vowel onset in ms
     (the syllable's perceptual beat), dur = time to the next vowel onset. */
  function lineDurations(toks, dict) {
    var seg = [];
    toks.forEach(function (t, wi) {
      var ph = phones(t.w, dict) || fallbackPhones(t.w), vIdx = [], i, k;
      ph.forEach(function (x, j) { if (x.s >= 0) vIdx.push(j); });
      var n = vIdx.length, syl = [];
      for (i = 0; i < ph.length; i++) syl[i] = n ? 0 : -1;
      for (k = 0; k < n; k++) {
        syl[vIdx[k]] = k;
        var a = vIdx[k], b = k + 1 < n ? vIdx[k + 1] : ph.length;
        var onsetN = k + 1 < n ? (b - a - 1 >= 2 && legalOnset2(ph[b - 2].p, ph[b - 1].p) ? 2 : b - a - 1 >= 1 ? 1 : 0) : 0;
        for (i = a + 1; i < b; i++) syl[i] = i >= b - onsetN ? k + 1 : k;
      }
      ph.forEach(function (x, j) {
        seg.push({p: x.p, v: x.s >= 0, wi: wi, pos: j, syl: syl[j], nSyl: n, vpos: syl[j] >= 0 ? vIdx[syl[j]] : -1,
          stressed: syl[j] >= 0 && t.m[syl[j]] === 1});
      });
    });
    var lastW = -1, lastS = -1;
    seg.forEach(function (s) { if (s.v) { lastW = s.wi; lastS = s.syl; } });
    var total = 0;
    seg.forEach(function (s, i) {
      var prev = seg[i - 1], next = seg[i + 1], sameNext = next && next.wi === s.wi ? next : null;
      var tab = KL[s.p === 'AH' && s.v && !s.stressed ? 'AX' : s.p], INH = tab[0], MIN = tab[1], pr = 1;
      var finalSyl = s.wi === lastW && s.syl === lastS;
      if (finalSyl && (s.v || s.pos > s.vpos)) pr *= 1.4;           // 2 clause-final lengthening
      if (s.v && !finalSyl) pr *= 0.6;                               // 3 non-phrase-final shortening
      if (s.v && s.syl < s.nSyl - 1) pr *= 0.85;                     // 4 non-word-final shortening
      if (s.v && s.nSyl > 1) pr *= 0.8;                              // 5 polysyllabic shortening
      if (!s.v && s.pos > 0) pr *= 0.85;                             // 6 non-initial consonant shortening
      if (!s.stressed) {                                             // 7 unstressed shortening
        MIN /= 2;
        if (s.v) pr *= (s.syl > 0 && s.syl < s.nSyl - 1) ? 0.5 : 0.7;
        else pr *= (LIQGL[s.p] && next && next.v) ? 0.1 : 0.7;
      }
      if (s.v) {                                                     // 9 postvocalic context
        var f = 1;
        if (sameNext && !sameNext.v) f = VDFRIC[sameNext.p] ? 1.6 : VDPLOS[sameNext.p] ? 1.2 : NASAL[sameNext.p] ? 0.85 : VLPLOS[sameNext.p] ? 0.7 : 1;
        else if (!sameNext && finalSyl) f = 1.2;
        pr *= finalSyl ? f : 1 + 0.5 * (f - 1);                      // halved away from the phrase end (simplification)
        if (next && next.v) pr *= 1.2;                               // 10 cluster rules
        if (prev && prev.v) pr *= 0.7;
      } else {
        var pc = prev && !prev.v, nc = next && !next.v;
        if (pc && nc) pr *= 0.5; else if (pc || nc) pr *= 0.7;
      }
      var d = (INH - MIN) * pr + MIN;
      if (s.v && s.stressed && prev && VLPLOS[prev.p] && prev.p !== 'CH') d += 25; // 11 aspiration
      s.start = total; s.dur = d; total += d;
    });
    var syls = [];
    seg.forEach(function (s) { if (s.v) syls.push({wi: s.wi, j: s.syl, onset: s.start, vowel: s.dur}); });
    syls.forEach(function (y, i) { y.dur = (i + 1 < syls.length ? syls[i + 1].onset : total) - y.onset; });
    return {syls: syls, speech: total, total: total + PAUSE, segs: seg};
  }

  /* Split a text into playable lines. Verse lines stay whole; a line longer
     than maxSyl (prose) breaks after clause punctuation, or hard at maxSyl.
     Each line carries predicted syllable timing. */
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
      return {words: ws, text: ws.map(function (t) { return t.show; }).join(' '), timing: lineDurations(ws, dict)};
    });
  }

  var api = {parseDict: parseDict, phones: phones, heuristicSyllables: heuristicSyllables, stressDigits: stressDigits,
    metricalStress: metricalStress, words: words, textStressSequence: textStressSequence, coverage: coverage,
    lineDurations: lineDurations, levelLines: levelLines};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QStress = api;
})(this);
