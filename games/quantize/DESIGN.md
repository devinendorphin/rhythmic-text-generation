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
| 4 Ratio, 120 BPM | 3 against 4 | 0, ¼, ⅓, ½, ⅔, ¾ | two grids at once, see §5g |
| 5 Pentad, 112 BPM | 5 against 4 | 16ths ∪ quintuplets | see §5h |
| 6 Heptad, 104 BPM | 7 against 4 | 16ths ∪ septuplets | see §5h |
| 7 Phase, 126 BPM | straight 16ths | 0, ¼, ½, ¾ | the builds phase, see §5j |

(Positions are fractions of a beat. Since §5h the clock has 840 ticks per beat, so
the straight 16ths are ticks 0, 210, 420, 630.)

So an 8-lock release *swings* in zone 2 and *bounces* in triplets in zone 3. The
quantization trick from §1 now carries style, not just correctness. Every boss
switches to **half-time** drums, the drop's classic contrast move. The automated
playtest checked every pending event in all three zones: none fell off its groove's grid.

### 5c. Text levels (Play a text)

Paste any text, or pick Blake, Shakespeare, Austen or consonant noise.

- **Its stress pattern is the drum track, timed by predicted duration.** A pitched
  tom on beats (louder for primary stress, ringing as long as the syllable), a rim
  click on offbeats. In text levels the DJ's four-on-the-floor kick waits until
  layer 3, so layers 1–2 are the text's own rhythm, bare. Timing (§5d) replaced the
  first version's equal 8th notes.
- **Its words are the targets.** Each line flies in as a row in reading order.
  Hit points = syllables (max 4), and each hit *sings* that syllable:
  stressed syllables play high and loud, unstressed ones low and soft. Lock a whole
  line and release, and you hear its stress contour as a melody on the grid. A
  word's label swells when its syllable sounds in the drums. The current line runs
  along the bottom with the sounding word lit.
- **Same rules as the toolkit.** `prosody.js` ports `musicality.phonology`'s
  stress rules line for line: first CMUdict pronunciation, monosyllabic function
  words demoted, and OOV words get the vowel-group count with an alternating 1-0
  guess. `tests/test_quantize_stress.py` checks the port against the Python on
  Tyger, Sonnet 18, Austen and the consonant-noise case. `cmu-phones.txt` (2.2 MB,
  about 760 KB gzipped, loaded only when the text screen opens) holds the first
  pronunciation of every word and is built by `tools/build_phones_dict.py`.
- **Coverage first, per CLAUDE.md.** Before play, the screen shows dictionary
  coverage, word, line and stress-density counts, the predicted speaking rate, a
  duration strip for the first two lines, and every guessed word. Below 80% it
  warns that the beat is mostly the guesser's: consonant noise scores 0% and plays as
  a perfect pulse, the same artefact as the corrected standing finding. In play,
  guessed words are silver with a "?" and coverage stays on the HUD.

### 5d. Syllable timing: predicted durations, quantized

Text carries no durations; only a recording does. The closest text-only stand-in
is a speech-synthesis duration model, so `prosody.js` implements one after
**Klatt (1979)**. Each phoneme has an inherent and a minimum duration, and rules
scale the compressible part:

- clause-final lengthening and non-phrase-final shortening
- non-word-final and polysyllabic shortening
- non-initial-consonant shortening
- unstressed shortening
- the voicing of the following consonant
- consonant clusters and aspiration
- a 200 ms pause at each line end

Each level line is treated as one phrase. The labels say **predicted, not
measured** everywhere they appear. The phoneme table and rule constants are from
memory of the published model: check them against Klatt 1979 / Allen, Hunnicutt &
Klatt 1987 before citing a number. One constant is a deliberate simplification:
the voicing effect is halved away from the phrase end.

Placing it on the grid:

1. Each syllable's beat is its **vowel onset**. A syllable's perceptual center sits
   near the vowel, not the first consonant.
2. Predicted time is scaled so the text's *average* syllable lasts an 8th note
   (12 ticks), whatever the tempo.
3. Each onset snaps to the nearest slot of the zone's groove. A collision pushes
   the later syllable to the next free slot. The line pads to whole bars.

So the swing zone now swings the text and the club zone puts it in triplets.
Quantizing speech timing onto a groove is the game's whole trick, applied to the
text itself.

Tests check the model against known phonetic facts:

- "bead" is longer than "beat", and "bees" longer than "bead" (voicing)
- phrase-final syllables are longer than the same word medially
- "speed" has a longer vowel than "speedy"
- stressed vowels outlast unstressed ones
- predicted prose rate falls in the 3–7 syllables/s band of read English (Austen: 5.4)

**This corrected an earlier observation.** With equal 8ths, Tyger's four stresses
fell exactly on beats 1–4, and I described it as "almost house-like". With
predicted durations, "burning" compresses (polysyllabic shortening) and BRIGHT
lands on beat 2¾. The regularity came from the equal-duration simplification. The
Klatt model has no stress-timing compensation, so it can't say whether a reader
would stretch the line back onto the beat. A recorded reading could.

### 5e. Level select

Every zone and layer is open from the start. The title screen picks a zone
(Carrier, Sideband, Overtone, Ratio) and a starting layer (1–7 or Boss). The pick also
applies to text levels and Play again, and is stored on the device
(`localStorage` key `quantize.pick`). Starting at layer *n* sets that layer's
lock quota and music density. Boss starts spawn the boss after one bar of
half-time drums. After you clear a picked zone, play continues into the next
zone at layer 1, as in a normal run.

### 5f. Difficulty curve (retuned after play)

Playing it, layer 6 was "really, really hard — the polygons come at you very
fast". In the code, layer difficulty came from formulas that stepped at
different layers, so the steps piled up. At layer 5, enemy shots went from a 4-beat
to a 3-beat flight, and formations started arriving every bar instead of every
other bar. At layer 6, one more shot could be in flight at once. Now a single
table `DIFF` sets each layer, and shots always take 4 beats to arrive (1.94 s at
124 bpm, 1.71 s at 140). Layers add shots, never speed.

Measured with no input and the player kept alive, 45 s per layer, zone 1 (124 bpm):

| layer | old shots/min | old flight | new shots/min | new flight |
|---|---|---|---|---|
| 2 | 12 | 1.94 s | 7 | 1.94 s |
| 3 | 21 | 1.94 s | 21 | 1.94 s |
| 4 | 40 | 1.94 s | 27 | 1.94 s |
| 5 | 44 | 1.45 s | 24 | 1.94 s |
| 6 | 65 | 1.45 s | 31 | 1.94 s |
| 7 | 73 | 1.45 s | 40 | 1.94 s |

Single 45 s runs are noisy (new 4 vs 5 is noise, not a dip). Zone 3 at 140 bpm
went from 72 shots/min with a 1.29 s flight at layer 6 to 35 with 1.71 s. Whether
the top layers are now too gentle is a playtesting question. Retune by editing
`DIFF`, not by adding formulas.

### 5g. Zone 4, Ratio: polyrhythm and just intonation

Asked for unconventional beat structures, "like Harry Partch". Partch's own system was
mostly about pitch: 43 tones to the octave in just intonation, all whole-number ratios.
The link to rhythm is Henry Cowell's (*New Musical Resources*, 1930): a rhythm and an
interval can be the same ratio at different speeds. Three beats against two, sped up
past about 20 per second, is a perfect fifth. The zone uses both ideas.

- **Two grids.** Cubes belong to a 4-stream, and their hits land on 16ths (every 6
  ticks). Pyramids belong to a 3-stream, and their hits land on 8th-note triplets
  (every 8 ticks). A mixed lock plays a real 3-against-4. Each family swells on its
  own pulse (4 per bar or 3 per bar). The square and triangle beside the fire button
  pulse with the two streams.
- **Rhythm ratio = pitch ratio.** Bells play harmonic *n* of the chord root *n* times
  per bar: the 3rd harmonic 3 times, the 4th 4 times, and later the 2nd, 6th and 8th.
  This is the Rhythmicon idea (Cowell and Theremin, 1931). The kick counts 4 and the
  bass counts 3.
- **Otonality and utonality.** These are Partch's two chord families. A cube volley
  climbs the harmonic series, R·4/4, 5/4, 6/4 … 11/4: the steps shrink as it rises.
  A pyramid volley climbs the mirror, the subharmonic series, R·11/11, 11/10 … 11/4:
  the steps widen as it rises. Both reach 11, Partch's limit. The chords are D
  otonal, G utonal, G otonal and A otonal (4:5:6:7). The 7/4 seventh is 31 cents flat
  of a piano's, and the 5/4 third is 14 cents flat.
- Pitches are fractional MIDI numbers (`J(r) = 12·log2 r`), so every existing voice
  plays the ratios exactly. Pads and leads lose their chorus detune in this zone,
  because detune beats against pure intervals.

Verified headless: in a bot run, 64 of 64 hits landed on their own stream. 123 hit
tones and 393 bell and lock tones matched an intended ratio to within 0.0000 cents.
A text level in Ratio lands syllables on both grids (ticks 0 8 18 32 42 56 64). The
zone follows Overtone in a normal run.

### 5h. 5 and 7: the clock rework

The 24-tick clock couldn't divide a beat into 5 or 7. I first said a finer clock
would cost too much on old phones and that it needed a scheduler that skips unused
ticks. Measuring showed that was wrong. With 6× CPU throttling and a Galaxy S5 viewport, 20 s
on Carrier layer 5:

| clock | ticks walked | script time | total main-thread time |
|---|---|---|---|
| 24 per beat (old) | 49/s | 141–150 ms/s | 964–970 ms/s |
| 840 per beat (new) | 1,733/s | 163–165 ms/s | 961–970 ms/s |

Rendering saturates the throttled CPU in both cases. The extra ticks add about
15–20 ms/s of script, so the simple design stands: **840 ticks per beat**. 840 = 24 × 35,
so every 16th, swing and triplet position of the old clock stays exact, and fifths
and sevenths of a beat or a bar become exact too. Tick positions are now written as
fractions of a beat (`BT(7/24)`), not literals. Slot lookup is an `Int16Array`, not
`indexOf`.

**Two new zones**, built like Ratio (§5g): cubes on 16ths, and the other family on
n-tuplets. The bass and the bells count *n* per bar, and harmonic *h* rings *h*
times a bar.

- **Pentad, 5 against 4, 112 BPM.** Pentagonal prisms fire in quintuplets. The tuning
  is **5-limit**, with no sevens: C otonal (1, 5/4, 3/2, 15/8), F utonal (minor
  10:12:15), then A-flat on 8/5 (a just chromatic mediant), then G. The bells are
  the 5th harmonic ×5 per bar against the 4th ×4, then the 2nd and 10th, then the 8th.
- **Heptad, 7 against 4, 104 BPM.** Heptagonal prisms fire in septuplets. The tuning
  is **7-limit**: E otonal with the 7/4 seventh, A utonal, then a chord rooted a
  septimal 7/8 below E (231 cents down, between a tone and a minor third), then B.
  The bells are the 7th harmonic ×7 per bar against the 4th ×4.

The zones slow down as the odd number grows, because 7 per beat at 104 BPM is
already 12 notes a second.

Verified headless:
- In bot runs, 190 hits across the three polyrhythm zones were all on their own
  stream's grid, with none on the wrong stream.
- 194 hit tones and 1,008 bell and lock tones matched their intended ratios to
  0.0000 cents.
- Zones 1–3 on the new clock: 0 of 69 hits off their groove.
- Tyger's first line lands on identical beats on both clocks: 0, ½, 1, 1½, 2, 2¼,
  2¾.

### 5i. The metronome boss (Heptad)

Ligeti's *Poème symphonique* (1962) is for 100 metronomes, wound and set to different
tempos, left to run down until one remains. Heptad's boss stages it as a game: in REZ
the beat is given and you decorate it; here you clear the noise until the beat is left.

- **Streams in audio time.** Each metronome is a stream with its own period, scheduled
  at exact `AudioContext` times rather than on the tick grid. This is the first
  stream type the tick clock doesn't constrain. `metroRun` walks them in time order
  alongside the ticks, so a kill silences every later click.
- **Tempos.** There are 16 (10 on low-end audio), all ratios of the zone tempo. Half
  are just (1/2, 2/3, 3/4, 5/4, 4/3, 3/2, 5/3, 7/4), so they keep realigning with the
  beat. Half are irrational (1/√2, 1/φ, π/4, √5/2, e/2, √2, π/2, φ), so they never
  realign, as in Nancarrow's canons. Each metronome shows its ratio, and its arm
  swings in its own time, reaching an extreme on every click.
- **Shots.** A shot at a metronome lands on that metronome's next click, not on
  the grid. Its pitch is its tempo ratio heard as an interval (octave-reduced) and
  climbing its own harmonics: Cowell's rhythm–pitch identity again. A metronome
  takes three hits, so slow ones take longer to stop.
- **The beat comes back.** With no metronome stopped, the zone's drums are silent and
  only a quiet pad holds the harmony. At a quarter stopped the kick returns, at half
  the bass and hats, at three quarters the bells. When only the core is left, the
  shield drops, the full track crashes in, and the core ticks at the zone tempo, so
  every hit on it falls on the beat.
- **Running down.** Each metronome is wound for 75–105 swings, so fast ones stop
  first and slow ones last, as in the piece. Left idle in a test, the first nine
  to stop ran at 130–182 bpm, between 34 and 42 s in. A player who never fires still
  reaches the core, more slowly and with fewer points.

Verified headless: 64 bot hits on metronomes and the core all landed on that
metronome's own click, to within 3.6×10⁻¹⁵ of a period. The stages
(silence → kick → bass and hats → bells → one pulse) played in order, the zone cleared
and the run looped to zone 1. A bot clears the field in 4.3 s, which no thumb can.
A human needs at least six full sweeps for the 48 metronome hits.

**First human playtest (phone, 2026-12-15):** "rather formidable", and beaten. The
metronomes firing at the player read as "the little ones in a circle shooting". The
worry that a human would clear the field too fast to hear the beat come back didn't
show up as a complaint. Asked whether the beat came back as metronomes stopped: "yeah
I could hear the drums come back." So the noise-to-pulse arc survives human pacing.

### 5j. Zone 7, Phase: the build is a phase shift

Steve Reich's phasing (*Piano Phase*, 1967) has two players on one pattern. One
speeds up very slightly until it's a note ahead, then holds that new alignment.
Here that process replaces the riser.

- **Two mallet voices.** They play one original 7-note pattern (B minor pentatonic)
  on 16ths, panned left and right. The arpeggio and lead are left out, so the two
  voices are the melody.
- **Each build is one phase shift.** It lasts 3–5 bars. The right voice is now an
  audio-time stream, like the metronomes (§5i), that fits N+1 notes into N 16ths.
  It drifts ahead at a constant rate. Halfway through it sits half a 16th ahead,
  where the composite blurs into a 32nd-note gallop. At the drop it lands exactly on
  the grid, one note further on. Then it's back on the tick grid at the new offset:
  same rhythm, a new composite melody (Reich's plateaus).
- **Seven drops bring it round.** A pattern of 7 notes and 7 drops (into layers 2–7
  and the boss) means the boss arrives in unison. The voices are realigned for the
  fight.
- **Phase dial.** A dot for each voice sits on a circle of sevenths beside the fire
  button. During a build the right voice's dot slides one seventh.
- The build keeps the high-pass sweep, gentler here (to 260 Hz rather than 700),
  and drops the noise riser: the phasing is the tension.
- Starting from the level select at layer *n* puts the voices *n*−1 steps apart.

Verified headless, across three bot-played builds, including the one into the boss:
- The drifting voice played N+1 notes in N 16ths, evenly spaced to 3×10⁻¹⁵ s.
- Its lead over the left voice rose monotonically from k to k+1 16ths
  (0.000 → 0.491 → 0.981, then to 1 at the drop).
- Its last note plus one period landed on the drop tick to within 5×10⁻¹⁴ s.
- The grid voice resumed on the next pattern note.
- Starting at layer 7 (offset 6), the boss drop wrapped the offset to 0, so the
  boss arrives in unison.

**First human playtest (phone, 2026-12-15):** the mid-build drift "sounds definitely
like tension", so the phase shift does a riser's job. This is the first time the audio
has been heard by anyone; until now every check in this file was headless.

### 5k. Speech clock: text levels with no grid

The text screen now has a **Clock** choice. *Groove* is the §5d behaviour: the mean
syllable becomes an 8th note, each onset snaps to the zone's grid, and lines pad to
whole bars. *Speech* removes all of that. This is Partch's *Barstow* idea: the voice
sets the rhythm and the music follows.

- **Timing.** One millisecond of predicted speech (Klatt, §5d) is one millisecond of
  play. Onsets are not snapped: at 840 ticks a beat a tick is about 0.6 ms. A line
  starts when the previous one ends, with no padding to the bar: its predicted length,
  including the 200 ms pause.
- **Shots.** Every shot lands on the *next syllable of the text*, in this line or the
  next. The next line's onsets are worked out a line ahead for this. An 8-lock volley
  "says" eight syllables, and its pitches follow their stress: stressed high and
  loud, unstressed low and soft.
- **Music.** Nothing counts beats. Toms and rims mark the stresses as before, and
  each layer adds a part that plays *on syllables*:

  | layer | adds |
  |---|---|
  | 2 | bass on stressed syllables, a quiet pad per bar |
  | 3 | hats on every syllable |
  | 4 | an arpeggio that steps on each syllable |
  | 6 | a lead on primary stresses |
  | 7 | a crash at each line start |

  During a build, snares ride the syllables and swell toward the drop.
- **Bars are still there,** but only as an unheard container for chord changes, gate
  timing and drops. Enemy shots still arrive in 4 beats of the zone tempo. Metronome
  shots (§5i) keep the metronomes' own clocks, and Phase's drift (§5j) is off on this
  clock.
- **Two-line window.** Lines go by every second or two, so a line's words stay until
  shot, but only the current and previous lines are on screen. The two alternate
  between two depths. Without this, the first test frame stacked three lines' labels
  on top of each other.

Verified headless (Tyger, zone 1):
- Every syllable sat within 0.25 ms of its predicted onset, and 6 of the 7 in line 1
  fell off the grid.
- The first line lasts exactly its predicted 1,825 ms (0.94 bars). The groove clock
  pads it to 2 bars.
- All 64 bot hits landed on a syllable, and builds and drops ran through layer 6.
- With the two-line window, at most 2 lines and 12 words were on screen, and the
  worst frame had 6 overlapping label pairs, down from 12.
- The groove clock still places Tyger at 0, ½, 1, 1½, 2, 2¼, 2¾ beats.

### 5l. Cobralingus runs: the arrangement is a pipeline

The text screen takes a pasted **Cobralingus run**: the JSON that the sibling
engine writes with `python main.py run PIPELINE --json FILE`. A run is an
inlet and the text after each filter gate. Here each stage is one layer's
text. Layer 1 plays the inlet, and each drop sends the text through the next
gate. The boss plays the outlet. Building the song and running the pipeline
become the same act: you hear what a gate does to the rhythm at the moment the
new layer lands.

- **Mapping.** Stage *i* plays on layer *i*+1. A run with fewer than 8 stages
  holds its outlet from its last stage to the boss. A longer one is spread
  evenly over layers 1–7, and the boss always gets the outlet. Starting from
  the level select at layer *n* starts on that layer's stage. A new zone
  returns to the inlet.
- **Switching.** The new stage starts at the next line, and the line already
  playing finishes. Words already on screen stay until shot or expired, so for a
  few bars the old text's words drift past while the new text arrives. On the
  speech clock, volleys aim a line ahead, so a stage change re-aims them at the
  new stage's first line.
- **Coverage per stage.** The text screen lists every stage with its gate,
  coverage, density and guessed words. Stages under 80% show in warning pink. In
  play, the HUD names the gate beside the coverage, and each drop announces the
  new gate and its coverage.
- **Three presets.** "Tyger, decayed" is Tyger through a model `DECAY` (from the
  cobralingus gate-rhythm experiment) and then four signal gates: `LOW-PASS`,
  `PHASE: 1`, `GATE: 5/8`, `DELAY: 2`. "Jabberwocky, controlled" is five model
  gates chained: `CONTROL`, `ENHANCE`, `DECAY`, `GHOST EDIT`, `PURIFY`. It runs the
  coverage problem backwards: the inlet is 52% guessed, and CONTROL takes it to 100%
  by translating it, using Humpty Dumpty's own glosses from *Through the
  Looking-Glass* ("It was late afternoon, and the lithe, slimy badgers / Turned and
  dug in the grass around the sundial"). Layer 1 is the guesser's beat, and every
  layer after it is the dictionary's. The boss plays PURIFY's outlet: "Everything thin
  in me grieved. / Everything lost in me howled."
  "Kubla, improvised" (added later) is the first run made the way Noon describes
  working, one gate chosen after reading the last: Coleridge through `RELEASE
  VIRUS`, `PURIFY`, `GATE: 5/8`, `SAMPLE` (from Coleridge's own preface, the
  person from Porlock) and `GHOST EDIT`. The three model gates were run by hand in
  the session, not by API, and the export says so. The boss plays the ghost: "down
  to a sea you could spell with one letter."
- **Gates, live.** Under the text box, a gate box sends the current text (a pasted
  poem, or the last stage of a loaded run) through any of the engine's 18 model
  gates, asked of Claude through the artifact's `sample` capability, and appends
  the answer as the run's next stage. The result is shown in full, so the player
  reads it and then chooses the next gate: Noon's method ("once a text is
  transformed, another gate is chosen"), and the engine's `improvise` mode, inside
  the game. INHABIT comes first in the list, with a field for anything the player
  names; DRUG, SAMPLE and SHAPE use the same field for their parameter. The
  prompts are the engine's own, written into `gates.js` by cobralingus
  `tools/export_gates.py` (`--check` reports a stale copy), so the game and the
  engine send the same words. The box shows only on claude.ai, where the
  capability exists. Two presets, "Kubla, from the sea" and "Tyger, from the
  comma", are INHABIT runs made earlier, so the gate plays without Claude.
  Verified headless with a stand-in for Claude: INHABIT then GHOST EDIT chain,
  each gets its own prompt and the previous stage's text, and no console errors.

**What the preset showed.** Model DECAY took Tyger from 100% to 82% coverage
("burnng", "ey", "symmet", "ry"). LOW-PASS, which keeps only stressed words,
then took it to 75%. The letter-guesser floors an unknown word at one syllable
with its stress on the first, so it calls "ey" and "ry" stressed. LOW-PASS
keeps the guessed words and drops real unstressed ones. Stress density rose
from 0.59 to 0.74, and part of that is the guesser's. This is the standing
finding's fallback artefact again, now as a filter that selects for it.

Verified headless (Chromium, 390×844, fidelity held at full):
- Groove clock, zone 1: layers 1–8 played INLET, DECAY, LOW-PASS, PHASE, GATE,
  then DELAY on layers 6, 7 and the boss, and each layer's current line came from
  its own stage.
- Starting at zone 2, layer 5 began on GATE's text.
- The speech clock passed through the same eight stages.
- No console errors. An idle run without the fidelity hold dies at layer 5, as
  any idle run does.

`window.__q.dropNow()` skips to the next layer. It is a test hook and is not
part of play.

## 6. Known limits

- Input-to-sound delay is still up to one grid slot plus ~120 ms lookahead plus
  the output delay. Sync makes visuals match what you hear, but it can't make sound
  arrive sooner.
- Tested only in headless Chromium at phone sizes, not on physical old phones.
  The mix has not been heard by the person who built it.
- Long prose lines are split at clause punctuation or hard at 14 syllables.
  That's a playability choice, not a prosodic claim.
- Durations are a 1979 rule model's predictions for one idealized reader, with
  every line read as its own phrase. A line just over a bar long pads to two bars,
  leaving a long rest.
- Text levels need `cmu-phones.txt` beside `index.html` (served over HTTP; opening
  the file directly from disk blocks the fetch).

## 7. Unbuilt: stranger time

Ideas, ranked by how well they fit a game whose core trick is quantizing the
player's input.

1. **Metronomes running down.** Built as Heptad's boss: see §5i.
2. **Phasing as the build.** Built as zone 7, Phase: see §5j.
3. **Speech as the only clock.** Built as the text screen's Speech clock: see §5k.
4. **Metric modulation as the drop.** Elliott Carter's technique: a subdivision of
   the old tempo becomes the new beat. In Ratio, the drop could turn the triplets
   into the new quarter notes, so the tempo jumps by 4/3 to a pulse the player is
   already playing. Over a zone the tempo climbs by just ratios, Cowell's
   rhythm–pitch identity again. The existing tempo-change hook covers it.
5. **Irama.** In Javanese gamelan, moving to a slower irama level halves the tempo
   while the elaborating parts double their density relative to the core melody.
   As a layer rule it would replace "add an instrument": each layer slows down and
   thickens at once.
6. **Additive meters.** Balkan 7/8 counted 2+2+3, or 9/8 as 2+2+2+3. Uneven beats
   make the shot grid limp. Bar length is a constant (`TPBAR`) in about 20 places,
   so this means a refactor to variable bar lengths.
7. **Euclidean grids** (Toussaint, 2005): k onsets spread as evenly as possible over
   n steps. E(3,8) is the tresillo, E(5,8) the cinquillo. A zone could grow its grid
   per layer: E(5,13), then E(7,13). It's even but never square.

Streams whose pulses aren't on the tick grid now exist: the metronome boss (§5i)
runs them in audio time beside the tick clock, which still owns the bar, chords and
drops. Phasing and Nancarrow-style irrational canons can reuse them.
