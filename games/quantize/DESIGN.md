# Quantize: design notes

An original rail shooter for phones that reuses the *structural* idea behind Rez
(United Game Artists, 2001), with every player action snapped to the grid of a
live-generated electronic track. Rez's name, avatar, characters, story, music, levels and look are
not used here.

Play: the published artifact link, or serve this folder over HTTP (`python -m http.server`) and open it on a phone.
Touch and drag across shapes to lock (max 8), lift to fire. Two-finger tap
fires FLOOD when the ring is full. Desktop: mouse, Space for FLOOD.

---

## 1. What Rez actually did, reverse-engineered

Your reading was right. Most of what felt like gameplay was an EDM arrangement
with a thin layer of interaction that could not go wrong. Taken apart, it worked
through these mechanisms:

| # | Mechanism | What it does to the player |
|---|-----------|----------------------------|
| 1 | **Input quantization.** Every lock and every impact sound is delayed to the next 16th note. | Sloppy thumb timing comes out as correct rhythm. You cannot play an off-beat sound, so a non-musician feels like a performer. The delay itself sounds intentional. |
| 2 | **Lock-and-release is phrase-writing.** Up to 8 locks; on release the impacts land on consecutive 16ths. | The number of locks is the length of a fill, and a full sweep of 8 is half a bar of notes. You choose density and placement. Pitch is authored. |
| 3 | **Progress is the arrangement.** One area is one track. Shooting nodes advances "layers", and each layer unmutes stems. | Playing a level means building a song in order (intro, build, drop). The level's structure *is* the song's structure. |
| 4 | **Choreography as notation.** Enemies enter on bar lines, move on beats, and run in 4/8/16-bar phrases. | The screen is a score you can read. Anticipation becomes musical anticipation. |
| 5 | **The rail.** No steering. | All attention goes to timing and aim, and the camera does the dancing for you. |
| 6 | **Synesthesia, low visual noise.** Wireframe, flat colour, the whole world pulses on the kick. | Sync is legible: you see the beat even with the sound off. |
| 7 | **Failure is rare and audible but never ugly.** Damage degrades you without breaking the music. | Flow beats challenge. Most players never "lose the song". |
| 8 | **Rhythm into the body.** Rumble on the beat, and the (in)famous vibrator peripheral. | A third sense locked to the same clock. |
| 9 | **The boss is the drop.** Climax of the track = climax of the level. | The emotional peaks of the music and the game coincide by construction. |

### Where the illusion is, and where it isn't

- **Authored, so not yours:** every pitch, the harmony, timbre, tempo, the
  order of layers, the form. You cannot play a wrong note.
- **Yours:** *when* fills happen and how dense they are, *how fast* the
  arrangement advances (pacing), and whether the track survives.

That makes Rez closer to a DJ or a remote mixer than an instrument: a
**constrained performance**. The illusion holds because every failure state is
still in key and on the grid.

I haven't measured how much of the rhythmic surface the player actually
contributes. The test is easy to state: record a session with input and one
without, and diff the onset streams. That would put a number on "illusion".

## 2. What "updated for today" means here

| Then | Now (this build) |
|------|------------------|
| Pre-recorded stems unmuted in order | **Music is generated live** in Web Audio, so the arrangement can react to the player, not just unmute |
| Health = avatar form | **Health = fidelity.** Damage closes a low-pass filter and drops layers. You *hear* your health before you look at it |
| Layer advances immediately | **Player-triggered build-up.** Destroying the gold *gate* starts a riser and snare roll, the kick drops out for the last bar, and the next layer lands on the next even bar line. You choose *when* the build starts; the grid decides *where* the drop lands. That split is the agency/structure split made explicit |
| Impact sounds are fixed samples | **Impact notes are chord tones of the current bar,** rising with lock index. An 8-lock release is always an arpeggio in key, whatever the chord |
| Gamepad, TV | **Phone, one thumb.** Drag-to-lock and lift-to-fire is the most natural touch gesture there is, and lock-and-release maps onto it exactly |
| Rumble pack | **Vibration API** on kills, drops, damage (Android only; iOS Safari doesn't expose it) |

Structure of a zone: 8 layers. Each layer adds an instrument, an environment element
(floor grid, ceiling grid, spokes) and enemy pressure. Layer 8 is the boss. After
the boss come a 4-bar breakdown, a riser, and the next zone at a faster tempo in a new key.

| Layer | Adds |
|------:|------|
| 1 | kick, off-beat open hat |
| 2 | off-beat bass |
| 3 | clap, 16th hats, floor grid |
| 4 | 16th arpeggio, heavy (2-hit) enemies |
| 5 | pad, rolling bass, ceiling grid |
| 6 | lead motif |
| 7 | percussion, arp octaves, crash every 4 bars, spokes |
| 8 | boss |

Damage: fidelity 3 caps nothing but closes the filter; fidelity 2 caps the
arrangement at layer 5, and fidelity 1 caps it at layer 3. Silver tetrahedra restore one step.

## 3. Phones of various generations

- **Canvas 2D, no WebGL.** Wireframes are cheap to draw on anything.
- **Automatic quality tiers** (render scale 0.75×–2×, glow pass on/off,
  star and particle counts). The game starts from a guess based on core count
  and memory, then steps down when the measured frame time stays over ~24 ms. It never
  climbs back above a tier it had to leave.
- **Touch events, not Pointer Events.** iOS 12 and older lack Pointer Events.
- **ES2015 syntax only**: no `?.`, `??` or class fields. `webkitAudioContext`
  fallback.
- **Fewer synth voices** on 2-core devices (pads drop to one oscillator per note).
- **iOS silent switch:** sets `navigator.audioSession.type = "playback"` where
  supported (Safari 17+). Older iPhones still need the switch off, and the title
  screen says so.
- Pauses itself when the tab is hidden and has a pause button inside the
  safe-area insets.

## 4. Architecture: one clock

The audio clock is the only clock. A scheduler runs ~120 ms ahead of
`AudioContext.currentTime`, one 16th at a time. **All game decisions** (spawns,
enemy fire, hits, damage, layer changes) are made when a step is scheduled, so
their sounds can be placed sample-accurately. **All visuals** are applied when
the audio clock (minus output latency) reaches that step. Enemies are defined as
functions of *beat number*, so their positions can't drift from the music.

Input is the one thing that arrives in real time. A lock is queued onto the next
unscheduled step, and a release assigns impacts to the following consecutive steps.

## 5. Version 2: updating it for the present day, for any phone

Each change below runs on every phone that runs version 1. None needs new hardware,
WebGL or a network connection beyond the page itself.

### 5a. Audio sync (Sync audio)

In 2001 everyone played on a wired TV. Today most phone players wear Bluetooth
earbuds, which add roughly 150–250 ms. That breaks the core promise that
your hit lands on the beat. The game plays 24 clicks at 90 BPM with **no visual
cue** and records your taps. It drops the first four (finding the pulse), takes each
tap's distance from the last click, and keeps the **median**. It refuses the
result if the taps scatter more than ±60 ms (median absolute deviation). The offset replaces
the device's self-reported latency for everything visual, so targets explode
when you *hear* them. It is stored per device.

Checked in headless Chromium against exact beat times: injected offsets of 150 and
280 ms were recovered to within 0.1 ms once the test harness's own timer jitter
was removed.

### 5b. The grid itself is a groove

The clock runs at 24 ticks per beat (MIDI's classic resolution). A *groove* is
the set of tick positions inside a beat where anything may land, including the
player's locks and hits:

| Zone | Groove | Positions per beat | Feel |
|------|--------|-------------------|------|
| 1 Carrier, 124 BPM | straight 16ths | 0, 6, 12, 18 | four on the floor |
| 2 Sideband, 130 BPM | 2-step swing | 0, 7, 12, 19 | UK garage: off-16ths late by 58% swing; kick on 1 and the "and" of 3 |
| 3 Overtone, 140 BPM | club triplets | 0, 8, 16 | Jersey club bounce: kicks 1, 2, 3, then the triplet stutter |

So an 8-lock release *swings* in zone 2 and *bounces* in triplets in zone 3. The
quantization trick from §1 now carries style, not just correctness. Every boss
switches to **half-time** drums, the drop's classic contrast move. The automated
playtest checked every pending event in all three zones: none fell off its groove's grid.

### 5c. Text levels (Play a text)

Paste any text, or pick Blake, Shakespeare, Austen or consonant noise.

- **Its stress pattern is the drum track.** One syllable sounds on every second
  grid slot: a pitched tom on beats (louder for primary stress), a rim click on
  offbeats. Each line is padded to whole bars. In text levels the DJ's four-on-the-floor kick
  waits until layer 3, so layers 1–2 are the text's own rhythm, bare.
- **Its words are the targets.** Each line flies in as a row in reading order.
  Hit points = syllables (max 4), and each hit *sings* that syllable:
  stressed syllables play high and loud, unstressed ones low and soft. Lock a whole
  line and release, and you hear its stress contour as a melody on the grid. A
  word's label swells when its syllable sounds in the drums. The current line runs
  along the bottom with the sounding word lit.
- **Same rules as the toolkit.** `stress.js` is a line-for-line port of
  `musicality.phonology`: first CMUdict pronunciation, monosyllabic function
  words demoted, and OOV words get the vowel-group count with an alternating 1-0
  guess. `tests/test_quantize_stress.py` checks the port against the Python on
  Tyger, Sonnet 18, Austen and the consonant-noise case. `cmu-stress.txt` (1 MB,
  about 380 KB gzipped, loaded only when the text screen opens) is built by
  `tools/build_stress_dict.py`.
- **Coverage first, per CLAUDE.md.** Before play, the screen shows dictionary
  coverage, word, line and stress-density counts, and every guessed word. Below 80% it
  warns that the beat is mostly the guesser's: consonant noise scores 0% and plays as
  a perfect pulse, the same artefact as the corrected standing finding. In play,
  guessed words are silver with a "?" and coverage stays on the HUD.

What this makes audible: Tyger (stress density 0.55, trochaic tetrameter) plays as
a steady, almost house-like tom pattern. The Austen sentence (0.36) plays as a
broken, syncopated one. That's the thesis of the repo, played as a game.

## 6. Known limits

- Input-to-sound delay is still up to one grid slot plus ~120 ms lookahead plus
  the output delay. Sync makes visuals match what you hear, but it can't make sound
  arrive sooner.
- Tested only in headless Chromium at phone sizes, not on physical old phones.
  The mix has not been heard by the person who built it.
- Long prose lines are split at clause punctuation or hard at 14 syllables.
  That's a playability choice, not a prosodic claim.
- Text levels need `cmu-stress.txt` beside `index.html` (served over HTTP; opening
  the file directly from disk blocks the fetch).
