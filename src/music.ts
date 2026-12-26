import { rng, type ZoneId } from '../shared/world';

/**
 * The score. Every piece is original, written here as notes and played live by the small
 * orchestra below: plucked strings are modelled, everything else is built from oscillators.
 * Nothing is loaded. Lengths are counted in eighth notes throughout.
 */
export type Place = 'title' | ZoneId;
type Voice = 'harp' | 'lute' | 'flute' | 'reed' | 'strings' | 'cello' | 'choir' | 'horn' | 'bell' | 'taiko' | 'tom' | 'frame' | 'tick';
export interface Note { at: number; len: number; midi: number; vel: number; voice: Voice }

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const shift = (s: string) => (s === '#' ? 1 : s === 'b' ? -1 : 0);

// ---------------------------------------------------------------- notation

interface Chord { root: number; third: number; fifth: number }
const chord = (s: string): Chord => { const m = /^([A-G])([#b]?)(m?)$/.exec(s)!, r = (STEP[m[1]] + shift(m[2]) + 12) % 12; return { root: r, third: (r + (m[3] ? 3 : 4)) % 12, fifth: (r + 7) % 12 }; };
/** Lowest note of a pitch class at or above `floor`. */
const above = (pc: number, floor: number) => floor + ((((pc - floor) % 12) + 12) % 12);

export interface Line { voice: Voice; bar: number; vel: number; up?: number; tune: string }
type Put = (voice: Voice, at: number, len: number, midi: number, vel: number) => void;
export interface Score {
  bpm: number;
  /** Eighths in a bar. */
  bar: number;
  /** One chord a bar. The accompaniment is worked out from these. */
  chords: string;
  lines: Line[];
  play: (put: Put, bar: number, c: Chord, start: number) => void;
  wind?: number;
  /** Evens the pieces out, so walking through a gate never startles anyone. */
  gain: number;
}

const HAVEN_A = 'D5:3 E5:1 F5:2 | E5:3 D5:1 C5:2 | D5:2 A4:2 D5:2 | E5:4 C5:2 | F5:3 G5:1 A5:2 | G5:3 E5:1 C5:2 | D5:3 B4:1 D5:2 | D5:6';
const HAVEN_B = 'A5:3 G5:1 F5:2 | G5:3 F5:1 E5:2 | F5:2 C5:2 F5:2 | G5:3 A5:1 B5:2 | A5:3 F5:1 D5:2 | E5:3 C5:1 A4:2 | C5:2 D5:2 E5:2 | D5:6';
const HAVEN_C = 'F5:4 D5:2 | C5:4 A4:2 | E5:3 F5:1 G5:2 | F5:2 E5:2 D5:2 | D5:3 F5:1 Bb5:2 | A5:4 F5:2 | G5:3 F5:1 D5:2 | E5:4 C#5:2';
const GROVE_A = 'D5:3 E5:1 G5:4 | F#5:2 E5:1 D5:1 A4:4 | B4:3 D5:1 E5:2 G5:2 | E5:6 D5:2 | B4:3 D5:1 G5:4 | A5:2 G5:1 E5:1 C5:4 | C5:2 E5:2 A5:2 G5:2 | F#5:6 _:2';
const SPIRE_A = 'G4:4 Eb4:2 F4:2 | G4:6 C4:2 | Ab4:4 F4:2 G4:2 | G4:8 | C5:4 Ab4:2 Bb4:2 | Db5:4 Bb4:4 | Ab4:2 G4:2 F4:2 Db4:2 | C4:8';

export const SCORES: Record<Place, Score> = {
  // The gates at night: a slow hymn for horn and voices.
  title: {
    bpm: 66, bar: 8, gain: 1.15,
    chords: 'Dm Bb F C Dm Gm Bb A Dm F C Gm Bb C Dm Dm',
    lines: [
      { voice: 'horn', bar: 0, vel: 0.62, tune: 'A4:6 G4:2 | F4:4 D4:4 | C5:4 A4:4 | G4:8 | A4:4 D5:4 | D5:3 C5:1 Bb4:4 | F4:2 G4:2 Bb4:4 | A4:4 C#5:4' },
      { voice: 'strings', bar: 8, vel: 0.62, tune: 'D5:6 E5:2 | F5:4 C5:4 | E5:3 D5:1 C5:4 | D5:4 Bb4:4 | D5:3 C5:1 Bb4:2 F4:2 | G4:4 C5:4 | A4:4 F4:4 | D4:8' },
      { voice: 'horn', bar: 8, vel: 0.4, up: -12, tune: 'D5:6 E5:2 | F5:4 C5:4 | E5:3 D5:1 C5:4 | D5:4 Bb4:4 | D5:3 C5:1 Bb4:2 F4:2 | G4:4 C5:4 | A4:4 F4:4 | D4:8' },
    ],
    play(put, bar, c, t) {
      for (const [pc, low] of [[c.root, 50], [c.third, 53], [c.fifth, 57]]) put('choir', t, 8, above(pc, low), bar < 8 ? 0.4 : 0.55);
      put('cello', t, 8, above(c.root, 36), 0.6);
      [c.root, c.fifth, c.root, c.third, c.fifth, c.third, c.root, c.fifth].forEach((pc, i) => put('harp', t + i, 2, above(pc, [50, 53, 58, 62, 65, 62, 58, 53][i]), i ? 0.3 : 0.45));
      if (bar % 4 === 0) put('taiko', t, 4, 36, 0.4);
      if (bar % 8 === 7) for (const [at, v] of [[4, 0.25], [6, 0.32], [7, 0.4]]) put('taiko', t + at, 2, 36, v);
    },
  },

  // Haven: a street tune in three, for harp and flute, with the strings joining in.
  haven: {
    bpm: 84, bar: 6, gain: 2,
    chords: `Dm C Dm Am ${'Dm C Dm Am F C G Dm Dm C F G Dm Am C Dm'} Bb F C Dm Bb F Gm A ${'Dm C Dm Am F C G Dm Dm C F G Dm Am C Dm'}`,
    lines: [
      { voice: 'flute', bar: 4, vel: 0.6, tune: `${HAVEN_A} | ${HAVEN_B}` },
      { voice: 'strings', bar: 20, vel: 0.66, tune: HAVEN_C },
      { voice: 'lute', bar: 28, vel: 0.62, tune: HAVEN_A },
      { voice: 'flute', bar: 28, vel: 0.3, up: 12, tune: HAVEN_A },
      { voice: 'flute', bar: 36, vel: 0.62, tune: HAVEN_B },
      { voice: 'strings', bar: 36, vel: 0.36, up: -12, tune: HAVEN_B },
    ],
    play(put, bar, c, t) {
      const low = above(c.root, 38);
      [low, above(c.fifth, low + 1), above(c.root, low + 12), above(c.third, low + 13), above(c.root, low + 12), above(c.fifth, low + 1)].forEach((m, i) => put('harp', t + i, i ? 2 : 6, m, i === 0 ? 0.56 : i === 3 ? 0.42 : 0.32));
      if (bar >= 12) for (const [pc, f] of [[c.root, 53], [c.third, 55], [c.fifth, 57]]) put('strings', t, 6, above(pc, f), bar < 20 ? 0.2 : 0.27);
      if (bar >= 20) { put('cello', t, 6, above(c.root, 36), 0.42); put('frame', t, 2, 50, 0.4); put('tick', t + 2, 1, 60, 0.22); put('frame', t + 4, 2, 53, 0.2); }
    },
  },

  // The Ashen Plains: a reed over a drone, and a drum somewhere behind the hills.
  ashen: {
    bpm: 72, bar: 8, wind: 0.5, gain: 1.5,
    chords: 'Em Em F Em Em Dm F Em Em Am Em F Em Dm Em Em Em F Em Em',
    lines: [
      { voice: 'reed', bar: 0, vel: 0.55, tune: 'E4:4 F4:2 G4:2 | F4:3 E4:1 D4:2 E4:2 | E4:6 _:2 | _:8 | B4:4 A4:2 G4:2 | A4:3 G4:1 F4:2 G4:2 | F4:4 E4:4 | _:8' },
      { voice: 'reed', bar: 8, vel: 0.62, tune: 'E4:2 G4:2 B4:4 | C5:3 B4:1 A4:2 B4:2 | B4:6 G4:2 | A4:2 G4:2 F4:4 | E4:3 F4:1 G4:2 F4:2 | D4:4 F4:4 | E4:8 | _:8' },
    ],
    play(put, bar, c, t) {
      put('cello', t, 8, 40, 0.5); put('cello', t, 8, 47, 0.3);
      if (bar >= 4) for (const [pc, f] of [[c.root, 52], [c.fifth, 55]]) put('strings', t, 8, above(pc, f), bar >= 16 ? 0.34 : 0.24);
      const e = above(c.root, 40);
      if (bar >= 4 && bar % 4 !== 3) [e, above(c.fifth, e + 1), e + 12, above(c.third, e + 12), e + 12, above(c.fifth, e + 1)].forEach((m, i) => put('lute', t + [0, 1, 2, 3, 5, 6][i], 2, m, i ? 0.26 : 0.42));
      put('taiko', t, 4, 36, bar % 2 ? 0.28 : 0.46);
      if (bar % 2) for (const [at, v] of [[3, 0.2], [6, 0.28], [7, 0.2]]) put('frame', t + at, 2, 48, v);
      if (bar % 8 === 7) for (let i = 0; i < 4; i++) put('taiko', t + 4 + i, 1, 38, 0.2 + i * 0.07);
    },
  },

  // Rimewold: bells over long cold chords, and wind on the ice.
  rime: {
    bpm: 60, bar: 8, wind: 1, gain: 1.5,
    chords: 'Bm G D A Bm G Em F#m G A Bm D Em G F# F# Bm G Em F#',
    lines: [
      { voice: 'bell', bar: 0, vel: 0.6, tune: 'F#5:3 D5:1 B4:4 | G5:3 F#5:1 D5:4 | A5:4 F#5:4 | E5:6 C#5:2 | D5:3 F#5:1 B5:4 | B5:2 A5:2 G5:4 | G5:2 F#5:2 E5:4 | C#5:8' },
      { voice: 'bell', bar: 8, vel: 0.62, tune: 'B5:3 A5:1 G5:2 D5:2 | C#6:3 B5:1 A5:2 E5:2 | D6:4 B5:4 | A5:6 F#5:2 | G5:3 F#5:1 E5:2 G5:2 | B5:4 G5:4 | F#5:4 A#5:4 | C#6:4 A#5:4' },
      { voice: 'flute', bar: 8, vel: 0.36, up: -12, tune: 'B5:3 A5:1 G5:2 D5:2 | C#6:3 B5:1 A5:2 E5:2 | D6:4 B5:4 | A5:6 F#5:2 | G5:3 F#5:1 E5:2 G5:2 | B5:4 G5:4 | F#5:4 A#5:4 | C#6:4 A#5:4' },
    ],
    play(put, bar, c, t) {
      for (const [pc, f] of [[c.root, 59], [c.third, 62], [c.fifth, 66]]) put('strings', t, 8, above(pc, f), 0.26);
      put('cello', t, 8, above(c.root, 38), 0.42);
      if (bar >= 8) for (const [pc, f] of [[c.root, 54], [c.fifth, 57], [c.third, 62]]) put('choir', t, 8, above(pc, f), bar >= 16 ? 0.46 : 0.28);
      [c.root, c.fifth, c.third, c.fifth].forEach((pc, i) => put('harp', t + i * 2, 3, above(pc, [47, 54, 62, 66][i]), i ? 0.26 : 0.36));
      if (bar >= 16) [c.fifth, c.root, c.third].forEach((pc, i) => put('bell', t + 1 + i * 2, 2, above(pc, 83), 0.2));
    },
  },

  // The Barrowdeep: a choir that has been singing the same four bars for a thousand years, and one bell.
  barrow: {
    bpm: 52, bar: 8, wind: 0.35, gain: 1.6,
    chords: 'Dm Dm Eb Dm Dm Gm Eb A Dm Dm Eb Dm Bb Gm Eb A Gm Dm Eb Dm',
    lines: [
      { voice: 'bell', bar: 0, vel: 0.42, tune: 'D5:8 | _:4 A4:4 | Bb4:6 G4:2 | A4:8 | D5:8 | _:4 Bb4:4 | G4:4 Eb5:4 | C#5:8' },
      { voice: 'choir', bar: 4, vel: 0.5, tune: 'D4:6 Eb4:2 | D4:4 Bb3:4 | G3:4 Bb3:4 | A3:8 | F4:6 E4:2 | F4:4 D4:4 | Eb4:4 G4:4 | F4:4 D4:4' },
      { voice: 'cello', bar: 12, vel: 0.6, tune: 'D3:3 F3:1 Bb3:4 | A3:3 G3:1 D3:4 | Eb3:4 G3:2 Bb3:2 | A3:4 C#4:4 | Bb3:6 A3:2 | A3:4 F3:4 | G3:4 Eb3:4 | D3:8' },
    ],
    play(put, bar, c, t) {
      put('cello', t, 8, 38, 0.5); if (bar % 2) put('cello', t, 8, 45, 0.24);
      for (const [pc, f] of [[c.root, 50], [c.fifth, 53]]) put('choir', t, 8, above(pc, f), bar >= 8 ? 0.4 : 0.26);
      // A heart, or something using one.
      put('taiko', t, 2, 33, 0.36); put('taiko', t + 1, 2, 33, 0.22);
      if (bar % 4 === 2) [0, 1, 2].forEach((i) => put('harp', t + 4 + i, 4, above(c.third, 62) + [0, 1, -2][i], 0.2));
      if (bar >= 16) for (const at of [4, 6]) put('tom', t + at, 1, 41, 0.18);
    },
  },

  // Thalmere: everything slow and ringing, as heard through water.
  deep: {
    bpm: 62, bar: 6, wind: 0.2, gain: 1.6,
    chords: 'D E D Bm D E F#m E D E C#m F#m Bm E D D G D G A Bm E D D',
    lines: [
      { voice: 'flute', bar: 4, vel: 0.46, tune: 'F#5:4 G#5:2 | B5:3 A5:1 G#5:2 | A5:2 C#6:4 | B5:6 | F#5:4 A5:2 | G#5:2 E5:4 | G#5:3 F#5:1 E5:2 | F#5:6' },
      { voice: 'bell', bar: 12, vel: 0.44, tune: 'D6:2 C#6:2 B5:2 | G#5:4 E5:2 | F#5:3 A5:1 D6:2 | A5:6 | B5:2 D6:2 G6:2 | F#6:4 D6:2 | B5:3 D6:1 G6:2 | E6:6' },
      { voice: 'choir', bar: 16, vel: 0.42, tune: 'B4:4 D5:2 | A4:6 | B4:4 G4:2 | C#5:6 | D5:4 B4:2 | B4:6 | A4:4 F#4:2 | A4:6' },
    ],
    play(put, bar, c, t) {
      put('cello', t, 6, above(c.root, 38), 0.42);
      for (const [pc, f] of [[c.root, 57], [c.third, 60], [c.fifth, 64]]) put('strings', t, 6, above(pc, f), 0.24);
      if (bar >= 8) for (const [pc, f] of [[c.root, 54], [c.fifth, 57]]) put('choir', t, 6, above(pc, f), 0.26);
      [c.root, c.fifth, c.third, c.root, c.fifth, c.third].forEach((pc, i) => put('harp', t + i, 4, above(pc, [50, 57, 62, 66, 69, 66][i]), i ? 0.24 : 0.36));
      if (bar % 2) put('bell', t + 3.5, 3, above(c.fifth, 84), 0.13);
      if (bar % 4 === 0) put('taiko', t, 4, 33, 0.3);
    },
  },

  // Sunscar: a reed that will not come down off its scale, and hands on skin drums.
  sands: {
    bpm: 96, bar: 8, wind: 0.7, gain: 1.4,
    chords: 'D D Eb D D D Cm D D D Eb D Gm Cm Eb D Gm Gm Eb D Cm Eb D D',
    lines: [
      { voice: 'reed', bar: 4, vel: 0.58, tune: 'D5:3 Eb5:1 F#5:4 | G5:2 F#5:1 Eb5:1 D5:4 | C5:2 D5:1 Eb5:1 C5:2 Bb4:2 | A4:8 | A4:2 Bb4:1 C5:1 D5:4 | Eb5:2 D5:1 C5:1 D5:2 A4:2 | Bb4:3 C5:1 Bb4:2 G4:2 | A4:8' },
      { voice: 'reed', bar: 12, vel: 0.62, tune: 'G5:3 A5:1 Bb5:4 | A5:2 G5:1 F#5:1 G5:4 | G5:2 F#5:1 Eb5:1 F#5:2 G5:2 | F#5:4 D5:4 | Bb5:2 A5:1 G5:1 A5:2 G5:2 | G5:2 F#5:1 Eb5:1 D5:4 | Eb5:3 F#5:1 G5:2 Eb5:2 | D5:8' },
      { voice: 'strings', bar: 12, vel: 0.34, up: -12, tune: 'G5:3 A5:1 Bb5:4 | A5:2 G5:1 F#5:1 G5:4 | G5:2 F#5:1 Eb5:1 F#5:2 G5:2 | F#5:4 D5:4 | Bb5:2 A5:1 G5:1 A5:2 G5:2 | G5:2 F#5:1 Eb5:1 D5:4 | Eb5:3 F#5:1 G5:2 Eb5:2 | D5:8' },
      { voice: 'horn', bar: 20, vel: 0.4, tune: 'C4:8 | Eb4:4 G4:4 | F#4:8 | D4:8' },
    ],
    play(put, bar, c, t) {
      put('cello', t, 8, 38, 0.46); put('cello', t, 8, 45, 0.26);
      const low = above(c.root, 45);
      if (bar >= 2) [low, low + 7, above(c.third, low + 1) + 12, low + 7, low + 12, low + 7].forEach((m, i) => put('lute', t + [0, 1.5, 2, 3, 5, 6.5][i], 2, m, i ? 0.24 : 0.4));
      for (const [at, v, p] of [[0, 0.6, 46], [1.5, 0.3, 53], [3, 0.42, 53], [4, 0.52, 46], [5.5, 0.26, 53], [6, 0.4, 53], [7, 0.24, 55]]) put('frame', t + at, 1, p, bar < 2 ? v * 0.6 : v);
      if (bar >= 8) for (const at of [0.5, 2.5, 4.5, 6.5]) put('tick', t + at, 1, 60, 0.18);
      if (bar >= 12) { put('taiko', t, 2, 36, 0.42); put('taiko', t + 4, 2, 36, 0.3); for (const [pc, f] of [[c.root, 55], [c.fifth, 58]]) put('strings', t, 8, above(pc, f), 0.22); }
    },
  },

  // Elmhallow: harp and flute under the trees, and nobody in a hurry.
  grove: {
    bpm: 92, bar: 8, gain: 1.7,
    chords: 'G Em C D G Em Am D G D Em C G C Am D Em Bm C G Am Em C D G D Em C G C D G',
    lines: [
      { voice: 'flute', bar: 8, vel: 0.56, tune: GROVE_A },
      { voice: 'strings', bar: 16, vel: 0.5, tune: 'G5:4 E5:4 | F#5:3 D5:1 B4:4 | C5:2 E5:2 G5:4 | D5:6 B4:2 | C5:3 E5:1 A5:4 | G5:2 E5:2 B4:4 | C5:2 D5:2 E5:4 | D5:4 F#5:4' },
      { voice: 'flute', bar: 20, vel: 0.36, tune: 'E5:3 G5:1 C6:4 | B5:2 G5:2 E5:4 | E5:2 F#5:2 G5:4 | F#5:4 A5:4' },
      { voice: 'lute', bar: 24, vel: 0.54, tune: GROVE_A.replace(/C5:2 E5:2 A5:2 G5:2 \| F#5:6 _:2$/, 'D5:2 F#5:2 A5:2 F#5:2 | G5:8') },
      { voice: 'flute', bar: 24, vel: 0.3, up: 12, tune: GROVE_A.replace(/C5:2 E5:2 A5:2 G5:2 \| F#5:6 _:2$/, 'D5:2 F#5:2 A5:2 F#5:2 | G5:8') },
    ],
    play(put, bar, c, t) {
      const low = above(c.root, 40), up = [low, above(c.fifth, low + 1), low + 12, above(c.third, low + 12), above(c.fifth, low + 13), above(c.third, low + 12), low + 12, above(c.fifth, low + 1)];
      up.forEach((m, i) => put('harp', t + i, i ? 3 : 8, m, i === 0 ? 0.5 : i === 4 ? 0.36 : 0.26));
      if (bar >= 4) for (const [pc, f] of [[c.root, 55], [c.third, 57], [c.fifth, 60]]) put('strings', t, 8, above(pc, f), bar >= 16 ? 0.24 : 0.17);
      if (bar >= 8) { put('cello', t, 8, above(c.root, 36), 0.34); put('frame', t, 2, 50, 0.3); put('frame', t + 3, 1, 55, 0.16); put('frame', t + 5, 1, 55, 0.2); put('tick', t + 6, 1, 60, 0.14); }
      // A bird that knows one song.
      if (bar % 8 === 3) for (const [at, m, v] of [[2, 86, 0.2], [2.5, 91, 0.2], [3, 88, 0.16], [5, 86, 0.14], [5.5, 91, 0.14]]) put('flute', t + at, 0.5, m, v);
    },
  },

  // The Wyrmgaol: a slow march with the weight of the chain in it.
  gaol: {
    bpm: 66, bar: 8, wind: 0.45, gain: 1.5,
    chords: 'Am Am Bb Am Am Am F E Am C Bb Am F Dm Bb E Dm Am Bb E',
    lines: [
      { voice: 'horn', bar: 4, vel: 0.5, tune: 'A3:6 B3:2 | C4:4 A3:4 | F3:4 A3:4 | G#3:8 | E4:6 D4:2 | C4:4 G4:4 | F4:4 D4:4 | E4:8' },
      { voice: 'choir', bar: 12, vel: 0.54, tune: 'C4:4 A3:4 | D4:6 F4:2 | D4:4 Bb3:4 | B3:4 G#3:4 | F4:4 D4:4 | E4:4 C4:4 | D4:4 F4:4 | E4:8' },
      { voice: 'bell', bar: 16, vel: 0.32, tune: 'A5:8 | E5:8 | D5:8 | G#4:8' },
    ],
    play(put, bar, c, t) {
      const r = above(c.root, 33);
      [0, 0, 12, 0, 7, 0, 1, 0].forEach((s, i) => put('cello', t + i, 1, r + s, i % 4 ? 0.3 : 0.52));
      if (bar >= 8) for (const [pc, f] of [[c.root, 48], [c.fifth, 52]]) put('choir', t, 8, above(pc, f), 0.3);
      put('taiko', t, 2, 34, 0.56); put('taiko', t + 4, 2, 34, 0.4); if (bar % 2) put('tom', t + 6.5, 1, 43, 0.26);
      // Links dragged over stone.
      if (bar >= 2) for (const [at, v] of [[2, 0.24], [2.25, 0.16], [2.5, 0.12], [6, 0.2], [6.25, 0.12]]) put('tick', t + at, 0.5, 60, v);
      if (bar % 8 === 7) for (let i = 0; i < 4; i++) put('taiko', t + 4 + i, 1, 36, 0.26 + i * 0.1);
    },
  },

  // The Firmament: strings that climb and do not have to come down.
  sky: {
    bpm: 80, bar: 8, wind: 0.9, gain: 1.4,
    chords: 'E C#m A B E G#m A B C#m G#m A E A B C#m C#m A E F#m B A B E E',
    lines: [
      { voice: 'strings', bar: 4, vel: 0.52, tune: 'B4:4 E5:4 | D#5:6 B4:2 | C#5:3 E5:1 A5:4 | F#5:8 | E5:4 G#5:4 | B5:6 G#5:2 | A5:3 G#5:1 E5:4 | E5:8' },
      { voice: 'strings', bar: 12, vel: 0.62, tune: 'C#5:2 E5:2 A5:4 | B5:6 F#5:2 | G#5:4 E5:4 | C#6:4 B5:4 | A5:3 G#5:1 E5:4 | G#5:4 B5:4 | A5:4 F#5:4 | F#5:4 D#5:4' },
      { voice: 'horn', bar: 12, vel: 0.5, up: -12, tune: 'C#5:2 E5:2 A5:4 | B5:6 F#5:2 | G#5:4 E5:4 | C#6:4 B5:4 | A5:3 G#5:1 E5:4 | G#5:4 B5:4 | A5:4 F#5:4 | F#5:4 D#5:4' },
      { voice: 'choir', bar: 20, vel: 0.56, tune: 'E5:4 C#5:4 | D#5:4 F#5:4 | E5:8 | E5:8' },
    ],
    play(put, bar, c, t) {
      put('cello', t, 8, above(c.root, 36), 0.44);
      const low = above(c.root, 52);
      [0, 1, 2, 3, 4, 5, 6, 7].forEach((i) => put('harp', t + i, 3, [low, above(c.third, low + 1), above(c.fifth, low + 1), low + 12, above(c.third, low + 13), low + 12, above(c.fifth, low + 1), above(c.third, low + 1)][i], i ? 0.24 : 0.38));
      if (bar >= 4) for (const [pc, f] of [[c.root, 52], [c.fifth, 56], [c.third, 60]]) put('choir', t, 8, above(pc, f), bar >= 12 ? 0.42 : 0.26);
      if (bar >= 12 && bar < 20) { put('taiko', t, 3, 36, 0.5); put('taiko', t + 4, 2, 36, 0.32); if (bar % 2) for (const [at, v] of [[6, 0.24], [7, 0.32]]) put('tom', t + at, 1, 45, v); }
      if (bar % 2 === 0) put('bell', t + 6, 3, above(c.fifth, 83), 0.16);
    },
  },

  // The Crimson Spire: war drums, a grinding ostinato, brass and a choir that wants you dead.
  // The Widow's Keep: a wedding song at the pace of a funeral, with rain in the harp. Halfway through it learns to march.
  keep: {
    bpm: 72, bar: 8, wind: 0.8, gain: 1.35,
    chords: 'Gm Gm Eb D Gm Cm Eb D Bb F Gm D Eb Cm D D Gm Eb Cm D Bb F D Gm Cm Gm D Gm',
    lines: [
      { voice: 'bell', bar: 0, vel: 0.42, tune: 'D5:8 | _:6 D5:2 | Eb5:8 | D5:8' },
      { voice: 'strings', bar: 4, vel: 0.58, tune: 'D5:5 C5:1 Bb4:2 | C5:4 Eb5:4 | G5:3 F5:1 Eb5:2 Bb4:2 | A4:6 D5:2 | F5:5 D5:1 Bb4:2 | C5:3 Bb4:1 A4:4 | G4:2 Bb4:2 D5:4 | F#5:8 | G5:5 F5:1 Eb5:2 | Eb5:3 D5:1 C5:2 G4:2 | A4:4 C5:4 | D5:8' },
      { voice: 'horn', bar: 16, vel: 0.6, tune: 'G4:3 A4:1 Bb4:4 | G4:3 Bb4:1 Eb5:4 | C5:3 D5:1 Eb5:2 C5:2 | D5:8 | F5:3 D5:1 Bb4:4 | A4:3 C5:1 F5:4 | F#5:4 D5:2 A4:2 | G4:8' },
      { voice: 'choir', bar: 24, vel: 0.5, tune: 'Eb5:4 C5:4 | D5:4 Bb4:4 | A4:4 F#4:4 | G4:8' },
    ],
    play(put, bar, c, t) {
      const low = above(c.root, 36), march = bar >= 16 && bar < 24;
      put('cello', t, 8, low, 0.5); if (bar >= 4) put('cello', t, 8, above(c.fifth, 43), 0.26);
      // Drops off a ledge: quick, and each a little lower than the last.
      [above(c.root, 74), above(c.fifth, 69), above(c.third, 65), above(c.root, 62), above(c.fifth, 57), above(c.third, 53)].forEach((m, i) => put('harp', t + (bar % 2 ? 1 : 0) + i, 2, m, 0.3 - i * 0.025));
      if (bar >= 8) for (const [pc, f] of [[c.root, 50], [c.third, 53], [c.fifth, 57]]) put('choir', t, 8, above(pc, f), march ? 0.44 : 0.24);
      if (bar >= 8) for (const [at, v] of march ? [[0, 0.62], [3, 0.3], [4, 0.46], [6, 0.34], [7, 0.3]] : [[0, 0.32], [6, 0.16]]) put('taiko', t + at, 2, 36, v);
      if (march) for (const [at, v] of [[2, 0.26], [3, 0.18], [6, 0.26]]) put('frame', t + at, 1, 52, v);
    },
  },

  // The Grey Muster: drums, and a horn call that nobody answers.
  muster: {
    bpm: 120, bar: 8, wind: 0.6, gain: 1,
    chords: 'Em Em Em Em Em C Am B Em C Am B G D C B Em C Am B Em Em B Em',
    lines: [
      { voice: 'horn', bar: 4, vel: 0.66, tune: 'E4:3 B4:5 | C5:3 G4:5 | A4:3 E5:3 D5:2 | D#5:6 B4:2' },
      { voice: 'choir', bar: 8, vel: 0.5, tune: 'B4:6 G4:2 | C5:6 B4:2 | A4:4 C5:4 | B4:8 | D5:6 B4:2 | A4:6 F#4:2 | G4:4 E4:4 | F#4:8' },
      { voice: 'horn', bar: 16, vel: 0.7, tune: 'E5:3 B4:5 | E5:3 G5:5 | E5:3 C5:3 A4:2 | F#5:6 D#5:2 | E5:8 | B4:8 | D#5:4 F#5:4 | E5:8' },
    ],
    play(put, bar, c, t) {
      const r = above(c.root, 36), full = bar >= 4 && bar < 20;
      for (const [at, v] of bar % 4 === 3 ? [[0, 0.8], [1, 0.4], [2, 0.6], [4, 0.75], [5, 0.45], [6, 0.65], [7, 0.8]] : [[0, 0.85], [3, 0.55], [6, 0.6]]) put('taiko', t + at, 2, 36, v);
      for (const [at, v] of [[1, 0.22], [2, 0.36], [4, 0.46], [5, 0.22], [7, 0.32]]) put('tom', t + at, 1, bar % 2 ? 43 : 46, full ? v : v * 0.7);
      if (bar >= 2) [0, 0, 7, 0, 0, 12, 7, 0].forEach((s, i) => put('cello', t + i, 1, r + s, i % 3 ? 0.34 : 0.54));
      if (full) for (let i = 0; i < 8; i++) put('tick', t + i, 1, 60, i % 2 ? 0.12 : 0.2);
      if (bar >= 12) for (const [pc, f] of [[c.root, 52], [c.fifth, 57]]) put('strings', t, 8, above(pc, f), 0.3);
    },
  },

  // Hollowring: feet stamping on stone, and brass that has played this every evening for three hundred years.
  arena: {
    bpm: 116, bar: 8, gain: 0.95,
    chords: 'Dm Dm Dm Dm Dm Eb Dm Cm Dm Eb Cm Dm Bb F Gm Dm Bb Eb Cm Dm Dm Eb Dm Dm',
    lines: [
      { voice: 'horn', bar: 4, vel: 0.68, tune: 'D4:3 A4:3 G4:2 | Bb4:4 G4:4 | F4:3 E4:1 D4:4 | Eb4:4 C4:4 | D4:3 A4:3 D5:2 | Eb5:4 Bb4:4 | C5:3 Bb4:1 G4:4 | A4:8' },
      { voice: 'strings', bar: 12, vel: 0.52, tune: 'D5:4 F5:4 | C5:6 A4:2 | Bb4:4 D5:4 | A4:8 | D5:4 F5:4 | G5:6 Eb5:2 | C5:4 Eb5:4 | D5:8' },
      { voice: 'horn', bar: 16, vel: 0.62, tune: 'F4:4 Bb4:4 | G4:4 Bb4:4 | Eb4:4 G4:4 | F4:8 | D5:3 A4:3 D5:2 | Eb5:6 Bb4:2 | A4:8 | D4:8' },
    ],
    play(put, bar, c, t) {
      const r = above(c.root, 36), late = bar >= 12;
      // Two stamps and a clap, over and over.
      for (const [at, v] of [[0, 0.8], [2, 0.62]]) put('taiko', t + at, 2, 36, v);
      put('frame', t + 4, 1, 54, 0.6);
      if (bar % 4 === 3) for (const [at, v] of [[5, 0.3], [6, 0.42], [7, 0.54]]) put('tom', t + at, 1, 45, v);
      if (bar >= 2) for (const [at, s, v] of [[0, 0, 0.5], [2, 0, 0.36], [3, 7, 0.32], [4, 0, 0.46], [6, 12, 0.34], [7, 7, 0.3]]) put('cello', t + at, 1, r + s, v);
      if (bar >= 4) for (let i = 1; i < 8; i += 2) put('tick', t + i, 1, 60, 0.14);
      if (late) for (const [pc, f] of [[c.root, 50], [c.fifth, 55]]) put('choir', t, 8, above(pc, f), 0.34);
    },
  },

  spire: {
    bpm: 132, bar: 8, gain: 0.95,
    chords: 'Cm Cm Db Cm Cm Cm Db Cm Cm Cm Db Cm Ab Bbm Db Cm Cm Cm Db Cm Ab Bbm Db Cm Ab Ab Bbm Bbm Db Db Cm Cm',
    lines: [
      { voice: 'horn', bar: 8, vel: 0.7, tune: SPIRE_A },
      { voice: 'horn', bar: 16, vel: 0.72, tune: SPIRE_A },
      { voice: 'strings', bar: 16, vel: 0.6, up: 12, tune: SPIRE_A },
      { voice: 'bell', bar: 24, vel: 0.5, tune: 'C6:8 | Eb6:8 | Db6:8 | F6:8 | Ab5:8 | Db6:8 | C6:8 | G5:8' },
    ],
    play(put, bar, c, t) {
      const r = above(c.root, 36), quiet = bar >= 24;
      [0, 0, 3, 0, 1, 0, -2, 0].forEach((s, i) => put('cello', t + i, 1, r + (i % 2 ? 12 : 0) + s, i % 4 ? 0.42 : 0.62));
      for (const [at, v] of bar % 4 === 3 ? [[0, 0.8], [2, 0.5], [3, 0.55], [4, 0.75], [5, 0.5], [6, 0.65], [7, 0.75]] : [[0, 0.85], [3, 0.5], [4, 0.65], [6, 0.5]]) put('taiko', t + at, 2, 36, quiet ? v * 0.6 : v);
      if (bar >= 4) for (const [at, v] of [[2, 0.42], [5, 0.3], [6, 0.42], [7, 0.28]]) put('tom', t + at, 1, 45, quiet ? v * 0.5 : v);
      if (bar >= 4 && !quiet) for (let i = 1; i < 8; i += 2) put('tick', t + i, 1, 60, 0.2);
      if (bar >= 12) for (const [pc, f] of [[c.root, 48], [c.fifth, 53], [c.third, 58]]) put('choir', t, 8, above(pc, f), bar >= 16 ? 0.62 : 0.45);
    },
  },
};

/** Turns a score into a flat list of notes in playing order. */
export function compile(s: Score): { notes: Note[]; length: number } {
  const notes: Note[] = [], bars = s.chords.split(' ');
  const put: Put = (voice, at, len, midi, vel) => notes.push({ voice, at, len, midi, vel });
  for (const l of s.lines) {
    let at = l.bar * s.bar;
    for (const w of l.tune.split(/[\s|]+/)) {
      const [n, d] = w.split(':'), m = /^([A-G])([#b]?)(\d)$/.exec(n);
      if (m) put(l.voice, at, +d, 12 * (+m[3] + 1) + STEP[m[1]] + shift(m[2]) + (l.up ?? 0), l.vel);
      at += +d;
    }
  }
  bars.forEach((c, i) => s.play(put, i, chord(c), i * s.bar));
  return { notes: notes.sort((a, b) => a.at - b.at), length: bars.length * s.bar };
}

// ---------------------------------------------------------------- instruments

const RATE = 32000;
const made = new Map<string, AudioBuffer>();
/** Struck and plucked sounds are worked out once every few semitones and then re-pitched. */
function sample(key: string, seconds: number, fill: (d: Float32Array, r: () => number) => void) {
  let b = made.get(key);
  if (!b) {
    b = new AudioBuffer({ length: Math.floor(RATE * seconds), sampleRate: RATE, numberOfChannels: 1 });
    const d = b.getChannelData(0);
    fill(d, rng(key.length * 97 + key.charCodeAt(key.length - 1)));
    let peak = 0;
    for (const x of d) peak = Math.max(peak, Math.abs(x));
    const tail = Math.floor(RATE * 0.12);
    for (let i = 0; i < d.length; i++) d[i] = (d[i] / peak) * Math.min(1, (d.length - i) / tail);
    made.set(key, b);
  }
  return b;
}
/** A plucked string: a burst of noise circulating in a delay line that loses its treble as it goes. */
const pluck = (midi: number, soft: number, ring: number, at: number) => sample(`pluck${soft}${midi}`, Math.min(3.2, ring), (d, r) => {
  const f = hz(midi), n = RATE / f, damp = 0.32, len = Math.floor(n - damp), frac = n - damp - len, ap = (1 - frac) / (1 + frac), keep = 10 ** (-3 / (f * ring));
  const line = new Float32Array(len);
  let low = 0;
  for (let i = 0; i < len; i++) line[i] = low += (r() * 2 - 1 - low) * soft;
  // Where the finger pulls the string decides which overtones it leaves out.
  const pick = Math.max(1, Math.floor(len * at)), raw = line.slice();
  for (let i = 0; i < len; i++) line[i] = raw[i] - raw[(i + len - pick) % len] * 0.85;
  let x1 = 0, y1 = 0, prev = 0;
  for (let i = 0, p = 0; i < d.length; i++, p = (p + 1) % len) {
    const x = line[p], s = ((1 - damp) * x + damp * prev) * keep;
    prev = x;
    y1 = ap * s + x1 - ap * y1;
    x1 = s;
    line[p] = y1;
    d[i] = x * Math.min(1, i / 40);
  }
});
const bell = (midi: number) => sample(`bell${midi}`, 3.4, (d) => {
  const f = hz(midi);
  for (const [k, a, t] of [[1, 1, 1.5], [2.004, 0.42, 0.9], [3.01, 0.2, 0.55], [4.17, 0.16, 0.34], [5.43, 0.1, 0.2], [8.2, 0.05, 0.07]]) if (f * k < RATE * 0.45) for (let i = 0; i < d.length; i++) d[i] += Math.sin((i / RATE) * 6.2832 * f * k) * a * Math.exp(-i / RATE / t) * Math.min(1, i / 60);
});
const drum = (key: string, seconds: number, f0: number, f1: number, fall: number, decay: number, slap: number, tone: number) => sample(key, seconds, (d, r) => {
  let ph = 0, low = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / RATE;
    ph += (f1 + (f0 - f1) * Math.exp(-t * fall)) / RATE;
    low += (r() * 2 - 1 - low) * tone;
    d[i] = (Math.sin(ph * 6.2832) + 0.35 * Math.sin(ph * 10.0)) * Math.exp(-t * decay) + low * slap * Math.exp(-t * 42);
  }
});

/** A stone hall, as decaying noise that darkens. */
export function hall(ctx: BaseAudioContext, seconds: number) {
  const n = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(2, n, ctx.sampleRate), r = rng(77);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let low = 0;
    for (let i = 0; i < n; i++) { const t = i / n; low += (r() * 2 - 1 - low) * (0.62 - 0.5 * t); d[i] = low * (1 - t) ** 2.6 * Math.min(1, i / (ctx.sampleRate * 0.012)); }
  }
  const c = ctx.createConvolver();
  c.buffer = b;
  return c;
}

/** One performance of one piece: its own volume, its own players, a share of the common hall. */
export class Stage {
  readonly notes: Note[];
  /** Seconds in one time through, and in one eighth note. */
  readonly length: number;
  readonly eighth: number;
  private level: number;
  private bus: GainNode;
  private send: GainNode;
  private vowel: GainNode | null = null;
  private desks = new Map<string, StereoPannerNode>();
  private waves = new Map<string, PeriodicWave>();
  private wind: AudioBufferSourceNode | null = null;
  private r = rng(5);

  constructor(private ctx: BaseAudioContext, out: AudioNode, reverb: AudioNode, place: Place, private lean: boolean) {
    const s = SCORES[place], { notes, length } = compile(s);
    this.notes = notes;
    this.eighth = 30 / s.bpm;
    this.length = length * this.eighth;
    this.level = s.gain;
    this.bus = ctx.createGain();
    this.bus.connect(out);
    this.send = ctx.createGain();
    this.send.connect(reverb);
    this.bus.gain.value = this.send.gain.value = s.gain;
    if (s.wind) this.blow(s.wind);
  }
  fade(to: number, seconds: number) {
    for (const g of [this.bus.gain, this.send.gain]) { g.cancelScheduledValues(0); g.setTargetAtTime(to, this.ctx.currentTime, seconds / 3); }
  }
  start() { for (const g of [this.bus.gain, this.send.gain]) g.value = 0.0001; this.fade(this.level, 1.2); }
  close() { this.wind?.stop(); this.bus.disconnect(); this.send.disconnect(); }

  play(n: Note, t0: number) {
    // Nobody in the band is a machine.
    const t = Math.max(this.ctx.currentTime, t0 + (this.r() - 0.5) * 0.014), v = n.vel * (0.93 + this.r() * 0.14), d = n.len * this.eighth;
    switch (n.voice) {
      case 'harp': return this.strike(t, pluck(Math.round(n.midi / 3) * 3, 0.3, 3.2, 0.42), n.midi - Math.round(n.midi / 3) * 3, v * 0.42, 0.45, (n.midi - 60) / 40);
      case 'lute': return this.strike(t, pluck(Math.round(n.midi / 3) * 3, 0.62, 2, 0.14), n.midi - Math.round(n.midi / 3) * 3, v * 0.4, 0.3, 0.25);
      case 'bell': return this.strike(t, bell(Math.round(n.midi / 4) * 4), n.midi - Math.round(n.midi / 4) * 4, v * 0.3, 0.8, (n.midi - 80) / 30);
      case 'taiko': return this.strike(t, drum('taiko', 1.6, 128, 54, 16, 3.6, 0.9, 0.25), n.midi - 36, v * 0.85, 0.5, -0.1);
      case 'tom': return this.strike(t, drum('tom', 0.9, 210, 104, 18, 7, 0.7, 0.4), n.midi - 45, v * 0.6, 0.45, 0.35);
      case 'frame': return this.strike(t, drum('frame', 0.7, 230, 128, 30, 9, 1.1, 0.5), n.midi - 50, v * 0.5, 0.4, -0.3);
      case 'tick': return this.strike(t, drum('tick', 0.12, 900, 700, 40, 60, 2.2, 0.95), n.midi - 60, v * 0.22, 0.25, 0.45);
      case 'flute': return this.wood(t, n.midi, d, v * 0.2, [1, 0.34, 0.12, 0.05, 0.02], 0.055, 0.5, 0.15);
      case 'reed': return this.wood(t, n.midi, d, v * 0.17, [0.75, 0.62, 0.8, 0.34, 0.3, 0.14, 0.1, 0.05], 0.09, 0.32, -0.1);
      case 'horn': return this.horn(t, n.midi, d, v * 0.23);
      case 'cello': return this.bow(t, n.midi, d, v * 0.17, Math.min(0.09, d * 0.3), 700, -0.25);
      case 'strings': return this.bow(t, n.midi, d, v * 0.13, Math.min(0.28, d * 0.3), 1700, 0.1);
      case 'choir': return this.sing(t, n.midi, d, v * 0.16);
    }
  }

  /** Seats a sound in the hall. Neighbours share a desk, so a note costs as few nodes as possible. */
  private place(g: AudioNode, wet: number, pan: number) {
    const seat = Math.max(-3, Math.min(3, Math.round(pan * 5))), k = `${wet}|${seat}`;
    let p = this.desks.get(k);
    if (!p) {
      const w = this.ctx.createGain();
      this.desks.set(k, (p = this.ctx.createStereoPanner()));
      p.pan.value = seat / 5;
      w.gain.value = wet;
      p.connect(this.bus);
      p.connect(w).connect(this.send);
    }
    g.connect(p);
  }
  private strike(t: number, b: AudioBuffer, semis: number, vol: number, wet: number, pan: number) {
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = b;
    s.playbackRate.value = 2 ** (semis / 12);
    g.gain.value = vol;
    s.connect(g);
    this.place(g, wet, pan);
    s.start(t);
  }
  /** Swells in, holds, lets go. Returns when it is silent. */
  private swell(g: GainNode, t: number, d: number, vol: number, attack: number, release: number) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.setTargetAtTime(vol * 0.82, t + attack, Math.max(0.1, d * 0.5));
    g.gain.setTargetAtTime(0, t + Math.max(attack, d), release / 4);
    return t + Math.max(attack, d) + release * 1.6;
  }
  private wave(parts: number[]) {
    const k = parts.join();
    let w = this.waves.get(k);
    if (!w) this.waves.set(k, (w = this.ctx.createPeriodicWave(new Float32Array(parts.length + 1), new Float32Array([0, ...parts]))));
    return w;
  }
  private voice(set: PeriodicWave | null, midi: number, cents: number, t: number, end: number, to: AudioNode) {
    const o = this.ctx.createOscillator();
    if (set === null) o.type = 'sawtooth'; else o.setPeriodicWave(set);
    o.frequency.value = hz(midi);
    o.detune.value = cents;
    o.connect(to);
    o.start(t);
    o.stop(end);
    return o;
  }
  /** Vibrato that arrives once the note has settled. */
  private vibrato(on: OscillatorNode[], t: number, end: number, rate: number, cents: number, wait: number) {
    const l = this.ctx.createOscillator(), g = this.ctx.createGain();
    l.frequency.value = rate;
    g.gain.setValueAtTime(0, t);
    g.gain.setValueAtTime(0, t + wait);
    g.gain.linearRampToValueAtTime(cents, t + wait + 0.35);
    l.connect(g);
    for (const o of on) g.connect(o.detune);
    l.start(t);
    l.stop(end);
  }
  private wood(t: number, midi: number, d: number, vol: number, parts: number[], attack: number, wet: number, pan: number) {
    const g = this.ctx.createGain(), end = this.swell(g, t, d * 0.94, vol, attack, 0.22), o = this.voice(this.wave(parts), midi, 0, t, end, g);
    // The note is approached from just below, and carries a little breath.
    o.frequency.setValueAtTime(hz(midi) * 0.986, t);
    o.frequency.linearRampToValueAtTime(hz(midi), t + 0.07);
    if (d > 0.4) this.vibrato([o], t, end, 5.1, 11, 0.28);
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), b = this.ctx.createGain();
    s.buffer = noise();
    s.loop = true;
    f.type = 'bandpass'; f.frequency.value = Math.min(9000, hz(midi) * 3); f.Q.value = 1.2;
    b.gain.value = 0.16;
    s.connect(f).connect(b).connect(g);
    s.start(t, this.r());
    s.stop(end);
    this.place(g, wet, pan);
  }
  private horn(t: number, midi: number, d: number, vol: number) {
    const g = this.ctx.createGain(), f = this.ctx.createBiquadFilter(), end = this.swell(g, t, d * 0.95, vol, 0.09, 0.4), top = hz(midi);
    f.type = 'lowpass'; f.Q.value = 0.6;
    f.frequency.setValueAtTime(top * 1.4, t);
    f.frequency.linearRampToValueAtTime(top * 4.2, t + 0.16);
    f.frequency.setTargetAtTime(top * 2.6, t + 0.2, 0.5);
    const w = this.wave([0.9, 0.8, 0.66, 0.5, 0.36, 0.25, 0.17, 0.11, 0.07]), on = [this.voice(w, midi, -4, t, end, f), this.voice(w, midi, 5, t, end, f)];
    if (d > 0.7) this.vibrato(on, t, end, 4.6, 6, 0.5);
    f.connect(g);
    this.place(g, 0.6, -0.15);
  }
  private bow(t: number, midi: number, d: number, vol: number, attack: number, bright: number, pan: number) {
    const g = this.ctx.createGain(), f = this.ctx.createBiquadFilter(), end = this.swell(g, t, d, vol, attack, d < 0.5 ? 0.16 : 0.55);
    f.type = 'lowpass'; f.frequency.value = Math.min(5200, bright + hz(midi) * 1.4); f.Q.value = 0.5;
    const on = (this.lean ? [-6, 7] : [-9, 1, 8]).map((c) => this.voice(null, midi, c, t, end, f));
    if (d > 0.8 && !this.lean) this.vibrato(on, t, end, 5.4, 7, 0.4);
    f.connect(g);
    this.place(g, 0.5, pan);
  }
  /** Voices share one throat: three resonances that turn a buzz into "ah". */
  private sing(t: number, midi: number, d: number, vol: number) {
    if (!this.vowel) {
      const to = this.ctx.createGain();
      this.vowel = this.ctx.createGain();
      for (const [f, q, v] of [[640, 5, 1], [1060, 7, 0.5], [2500, 9, 0.16], [260, 1, 0.42]]) { const b = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = v * 2; this.vowel.connect(b).connect(g).connect(to); }
      this.place(to, 0.9, 0);
    }
    const g = this.ctx.createGain(), end = this.swell(g, t, d, vol, Math.min(0.5, d * 0.4), 0.8);
    const on = (this.lean ? [-7, 8] : [-12, -2, 11]).map((c) => this.voice(null, midi, c, t, end, g));
    if (!this.lean) this.vibrato(on, t, end, 4.9, 9, 0.3);
    g.connect(this.vowel);
  }
  private blow(k: number) {
    const s = (this.wind = this.ctx.createBufferSource()), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(), l = this.ctx.createOscillator(), a = this.ctx.createGain(), b = this.ctx.createGain(), l2 = this.ctx.createOscillator();
    s.buffer = noise();
    s.loop = true;
    f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 1.6;
    g.gain.value = 0.028 * k;
    l.frequency.value = 0.07; a.gain.value = 190; l.connect(a).connect(f.frequency);
    l2.frequency.value = 0.113; b.gain.value = 0.016 * k; l2.connect(b).connect(g.gain);
    s.connect(f).connect(g).connect(this.bus);
    for (const n of [s, l, l2]) n.start();
    s.onended = () => { l.stop(); l2.stop(); };
  }
}
let hiss: AudioBuffer | null = null;
function noise() {
  if (!hiss) { hiss = new AudioBuffer({ length: RATE * 3, sampleRate: RATE, numberOfChannels: 1 }); const d = hiss.getChannelData(0), r = rng(19); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; }
  return hiss;
}

// ---------------------------------------------------------------- playing it live

/** Notes are handed to the audio thread this far ahead, so a slow frame never causes a gap. */
const AHEAD = 1.6;
class Music {
  on = localStorage.getItem('vaelmoor.music') !== '0';
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private reverb!: AudioNode;
  private want: Place | null = null;
  private now: { place: Place; stage: Stage; from: number; next: number } | null = null;
  private lean = matchMedia('(pointer: coarse)').matches;

  /** Called once the browser allows sound. Whatever should be playing starts then. */
  attach(ctx: AudioContext, to: AudioNode) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0.85;
    this.out.connect(to);
    this.reverb = hall(ctx, this.lean ? 1.8 : 2.8);
    const wet = ctx.createGain();
    wet.gain.value = 0.7;
    this.reverb.connect(wet).connect(this.out);
    setInterval(() => this.tick(), 200);
    this.begin();
  }
  play(place: Place) { if (this.want !== place) { this.want = place; this.begin(); } }
  toggle() {
    this.on = !this.on;
    localStorage.setItem('vaelmoor.music', this.on ? '1' : '0');
    this.begin();
    return this.on;
  }
  private begin() {
    if (!this.ctx) return;
    const place = this.on ? this.want : null, old = this.now;
    if (old?.place === place) return;
    if (old) { old.stage.fade(0, 1.4); setTimeout(() => old.stage.close(), 5000); }
    this.now = null;
    if (!place) return;
    const stage = new Stage(this.ctx, this.out, this.reverb, place, this.lean);
    stage.start();
    this.now = { place, stage, from: this.ctx.currentTime + (old ? 1 : 0.3), next: 0 };
    this.tick();
  }
  private tick() {
    const p = this.now, ctx = this.ctx;
    if (!p || !ctx || ctx.state !== 'running') return;
    for (;;) {
      if (p.next >= p.stage.notes.length) { p.next = 0; p.from += p.stage.length; }
      const n = p.stage.notes[p.next], t = p.from + n.at * p.stage.eighth;
      if (t > ctx.currentTime + AHEAD) return;
      // After a long stall the band picks up where it should be, instead of rushing through what it missed.
      if (t > ctx.currentTime - 0.06) p.stage.play(n, t);
      p.next++;
    }
  }
}
export const music = new Music();
