import { NOTE_NAMES, noteToSemitone, SCALES } from '../data/scales';
import { FRETBOARD_NOTES } from '../data/fretboardManual';
import { normalizeNote } from './musicLogicManual';

// ── Constants ───────────────────────────────────────────────────────────────

export const SPECIES = { FIRST: 1, SECOND: 2, THIRD: 3, FOURTH: 4, FIFTH: 5 };

export const MOTION = {
  CONTRARY: 'contrary',
  OBLIQUE: 'oblique',
  SIMILAR: 'similar',
  PARALLEL: 'parallel'
};

// §7 — Interval classification (semitones mod 12)
// Perfect consonances: unison/octave (0), P5 (7)
export const PERFECT_CONSONANCES = new Set([0, 7]);
// Imperfect consonances: m3 (3), M3 (4), m6 (8), M6 (9)
export const IMPERFECT_CONSONANCES = new Set([3, 4, 8, 9]);
// P4 (5) is consonant EXCEPT with bass — handled by isConsonantInContext()
// Dissonances: m2 (1), M2 (2), TT (6), m7 (10), M7 (11)
// P4 with bass is also dissonant
export const DISSONANCES = new Set([1, 2, 5, 6, 10, 11]);

// FRETBOARD_NOTES: string 0 = high E (E4), string 5 = low E (E2)
const STRING_BASE_MIDI = [64, 59, 55, 50, 45, 40];

// CF is restricted to the two lowest strings (strings 4=A and 5=low E)
export const CF_STRINGS = [4, 5];
const CF_MIDI_MIN = 40;
const CF_MIDI_MAX = 57;

const INTERVAL_NAMES = {
  0: 'unison', 1: 'm2', 2: 'M2', 3: 'm3', 4: 'M3', 5: 'P4',
  6: 'TT', 7: 'P5', 8: 'm6', 9: 'M6', 10: 'm7', 11: 'M7'
};

// §27 — Allowed melodic intervals (in semitones, absolute value)
// Steps: m2(1), M2(2). Leaps: m3(3), M3(4), P4(5), P5(7), m6(8), M6(9), P8(12)
// Forbidden: tritone(6), m7(10), M7(11), >M6 except P8
const ALLOWED_MELODIC_INTERVALS = new Set([1, 2, 3, 4, 5, 7, 8, 9, 12]);

// A melodic interval > 2 semitones is a "leap"
const LEAP_THRESHOLD = 3;

// Guitar playability: counterpoint voices use strings 0-3 (high E, B, G, D)
// and must stay within this fret span of the CF note so both are fingerable
const MAX_FRET_SPAN = 4;

// Melody range: voice should stay within an octave, never exceed a 10th
const MELODY_RANGE_IDEAL = 12;  // octave — warn if exceeded
const MELODY_RANGE_MAX = 16;    // major 10th — error if exceeded

// ── Pitch Helpers ───────────────────────────────────────────────────────────

export function fretToMidi(stringIndex, fretIndex) {
  return STRING_BASE_MIDI[stringIndex] + fretIndex;
}

export function midiToNoteName(midi) {
  return NOTE_NAMES[((midi % 12) + 12) % 12];
}

export function midiToOctave(midi) {
  return Math.floor(midi / 12) - 1;
}

export function noteNameToMidi(noteName, octave) {
  const semitone = noteToSemitone(normalizeNote(noteName));
  if (semitone < 0) return null;
  return (octave + 1) * 12 + semitone;
}

export function getIntervalClass(midi1, midi2) {
  return Math.abs(midi1 - midi2) % 12;
}

// §7/§54 — Consonance depends on whether bass voice is involved
// P4 is consonant between non-bass voices, dissonant with bass
export function isConsonant(intervalClass, involvesBass = true) {
  if (PERFECT_CONSONANCES.has(intervalClass)) return true;
  if (IMPERFECT_CONSONANCES.has(intervalClass)) return true;
  if (intervalClass === 5 && !involvesBass) return true; // P4 ok if not with bass
  return false;
}

export function isPerfectConsonance(intervalClass) {
  return PERFECT_CONSONANCES.has(intervalClass);
}

export function getMotionType(v1Before, v1After, v2Before, v2After) {
  const dir1 = Math.sign(v1After - v1Before);
  const dir2 = Math.sign(v2After - v2Before);

  if (dir1 === 0 && dir2 === 0) return MOTION.OBLIQUE;
  if (dir1 === 0 || dir2 === 0) return MOTION.OBLIQUE;
  if (dir1 !== dir2) return MOTION.CONTRARY;

  const interval1 = Math.abs(v1After - v1Before);
  const interval2 = Math.abs(v2After - v2Before);
  if (interval1 === interval2) return MOTION.PARALLEL;
  return MOTION.SIMILAR;
}

// ── Context Helpers ─────────────────────────────────────────────────────────

// Map counterpoint voice beat to the corresponding CF beat
function getCfBeat(voiceBeat, species) {
  if (species === 2 || species === 4) return Math.floor(voiceBeat / 2);
  if (species === 3) return Math.floor(voiceBeat / 4);
  return voiceBeat; // species 1 or default
}

// Determine if a voice is the bass (lowest) voice
function isBassVoice(voiceId) {
  return voiceId === 'cf';
}

// Determine if a voice pair includes the bass
function involvesBass(voiceId, otherId) {
  return voiceId === 'cf' || otherId === 'cf';
}

// §44 — Get the highest active voice ID (for outer voice detection)
function getHighestActiveVoiceId(voices) {
  const order = ['v3', 'v2', 'v1', 'cf'];
  for (const id of order) {
    const v = voices.find(v => v.id === id);
    if (v && v.notes.length > 0) return id;
  }
  return 'cf';
}

// Check if a voice pair is an "outer voices" pair (bass + highest)
function isOuterVoicePair(voiceId, otherId, voices) {
  const activeVoices = voices.filter(v => v.notes.length > 0 || v.id === voiceId);
  if (activeVoices.length <= 2) return true; // 2 voices: both are outer
  const highest = getHighestActiveVoiceId(voices);
  const hasBass = voiceId === 'cf' || otherId === 'cf';
  const hasHighest = voiceId === highest || otherId === highest;
  return hasBass && hasHighest;
}

// Get the CF note that sounds at a given counterpoint voice beat
function getOtherNoteAtBeat(otherVoice, voiceBeat, species, activeVoiceId) {
  // If the other voice is the CF (whole notes), map to CF beat
  if (otherVoice.id === 'cf') {
    const cfBeat = getCfBeat(voiceBeat, species);
    return otherVoice.notes[cfBeat] || null;
  }
  // If the active voice is the CF, the other voice has more subdivisions
  if (activeVoiceId === 'cf') {
    // Other voice may have multiple notes per CF beat — use the one at this beat
    return otherVoice.notes[voiceBeat] || null;
  }
  // Both are counterpoint voices: same beat mapping
  return otherVoice.notes[voiceBeat] || null;
}

// ── Rule Checkers ───────────────────────────────────────────────────────────

export function checkUniversalRules(voices, beatIndex, candidateMidi, voiceId, ctx = {}) {
  const violations = [];
  const { species = 1, totalBeats = 0 } = ctx;
  const activeVoice = voices.find(v => v.id === voiceId);
  if (!activeVoice) return violations;

  const otherVoices = voices.filter(v => v.id !== voiceId && v.notes.length > 0);
  const prevNotes = activeVoice.notes;
  const hasPrev = prevNotes.length > 0;
  const prevMidi = hasPrev ? prevNotes[prevNotes.length - 1].midi : null;

  // ──────────────────────────────────────────────────────────
  // MELODIC RULES (within the active voice)
  // ──────────────────────────────────────────────────────────

  if (hasPrev) {
    const melodicInterval = Math.abs(candidateMidi - prevMidi);
    const direction = Math.sign(candidateMidi - prevMidi);

    // §31 — Immediate note repeats discouraged (warning, not blocked)
    if (melodicInterval === 0) {
      violations.push({
        rule: 'no-note-repeat',
        description: 'Immediate note repetition is discouraged (§31)',
        severity: 'warning'
      });
    }

    // §27 — Only allowed melodic intervals
    if (melodicInterval > 0 && !ALLOWED_MELODIC_INTERVALS.has(melodicInterval)) {
      violations.push({
        rule: 'forbidden-melodic-interval',
        description: `Melodic interval of ${melodicInterval} semitones is not allowed (§27). Allowed: m2, M2, m3, M3, P4, P5, m6, M6, P8`,
        severity: 'error'
      });
    }

    // §27B — Tritone (6 semitones) explicitly forbidden melodically
    if (melodicInterval === 6) {
      violations.push({
        rule: 'no-tritone-melody',
        description: 'Melodic tritone is forbidden (§27)',
        severity: 'error'
      });
    }

    // §27 — Octave leap from/to leading tone warning
    // (only detectable if we know the scale — skip for now, covered by interval check)

    // §24 — Stepwise movement limits (max 7 in one direction)
    if (melodicInterval <= 2 && melodicInterval > 0) {
      let consecutiveSteps = 1;
      for (let i = prevNotes.length - 1; i >= 1; i--) {
        const step = prevNotes[i].midi - prevNotes[i - 1].midi;
        if (Math.abs(step) <= 2 && Math.abs(step) > 0 && Math.sign(step) === direction) {
          consecutiveSteps++;
        } else {
          break;
        }
      }
      if (consecutiveSteps >= 7) {
        violations.push({
          rule: 'too-many-steps',
          description: `More than 7 consecutive steps in one direction (§24). Count: ${consecutiveSteps + 1}`,
          severity: 'warning'
        });
      }
    }

    // §25 — Leap rules
    const isLeap = melodicInterval >= LEAP_THRESHOLD;

    if (isLeap) {
      // Count consecutive leaps
      let consecutiveLeaps = 1;
      let prevLeapDir = direction;
      let hasUnidirectional = false;

      for (let i = prevNotes.length - 1; i >= 1; i--) {
        const prevStep = Math.abs(prevNotes[i].midi - prevNotes[i - 1].midi);
        if (prevStep >= LEAP_THRESHOLD) {
          consecutiveLeaps++;
          const prevDir = Math.sign(prevNotes[i].midi - prevNotes[i - 1].midi);
          if (prevDir === direction) {
            hasUnidirectional = true;
          }
        } else {
          break;
        }
      }

      // Max 2 consecutive leaps in species 1-4; 3 in species 5
      const maxConsecutiveLeaps = species === 5 ? 3 : 2;
      if (consecutiveLeaps > maxConsecutiveLeaps) {
        violations.push({
          rule: 'too-many-consecutive-leaps',
          description: `More than ${maxConsecutiveLeaps} consecutive leaps (§25)`,
          severity: 'error'
        });
      }

      // No unidirectional leaps (except 2 unidirectional 3rds in species 4/5)
      if (hasUnidirectional && consecutiveLeaps >= 2) {
        const prevStep = Math.abs(prevNotes[prevNotes.length - 1].midi - prevNotes[prevNotes.length - 2].midi);
        const bothAreThirds = (melodicInterval === 3 || melodicInterval === 4) &&
                              (prevStep === 3 || prevStep === 4);
        const allowedUnidirectional = (species === 4 || species === 5) && bothAreThirds;

        if (!allowedUnidirectional) {
          violations.push({
            rule: 'unidirectional-leaps',
            description: 'Two or more leaps in the same direction are forbidden (§25)',
            severity: 'error'
          });
        }
      }

      // §25 — Large leaps (P5, m6, M6, P8) should be prepared and compensated
      if (melodicInterval >= 7) {
        // Check if previous motion was in opposite direction (preparation)
        if (prevNotes.length >= 2) {
          const prepDir = Math.sign(prevNotes[prevNotes.length - 1].midi - prevNotes[prevNotes.length - 2].midi);
          if (prepDir === direction && prepDir !== 0) {
            violations.push({
              rule: 'unprepared-large-leap',
              description: 'Large leap (≥P5) should be preceded by motion in opposite direction (§25)',
              severity: 'warning'
            });
          }
        }
        // Compensation happens on subsequent notes — warn that it's needed
        violations.push({
          rule: 'large-leap-needs-compensation',
          description: 'Large leap should be followed by stepwise motion in the opposite direction (§25)',
          severity: 'warning'
        });
      }

      // Check if previous was a large leap that hasn't been compensated
      if (prevNotes.length >= 2) {
        const prevStep = prevNotes[prevNotes.length - 1].midi - prevNotes[prevNotes.length - 2].midi;
        const prevLeapSize = Math.abs(prevStep);
        if (prevLeapSize >= 7) {
          // After a large leap, motion should be stepwise in opposite direction
          const fillsLeap = Math.sign(candidateMidi - prevMidi) !== Math.sign(prevStep)
                            && melodicInterval <= 2;
          if (!fillsLeap) {
            violations.push({
              rule: 'unfilled-leap',
              description: 'After a large leap, move stepwise in the opposite direction (§25)',
              severity: 'warning'
            });
          }
        }
      }
    }

    // §25 — Leap density limits
    if (prevNotes.length >= 9) {
      const window10 = Math.min(prevNotes.length, 9);
      let leapCount = isLeap ? 1 : 0;
      for (let i = prevNotes.length - 1; i >= Math.max(0, prevNotes.length - window10 + 1); i--) {
        if (i >= 1 && Math.abs(prevNotes[i].midi - prevNotes[i - 1].midi) >= LEAP_THRESHOLD) {
          leapCount++;
        }
      }
      const maxLeapsIn10 = (species === 2 || species === 3) ? 6 : 8;
      if (leapCount > maxLeapsIn10) {
        violations.push({
          rule: 'excessive-leap-density',
          description: `Too many leaps within 10 consecutive notes: ${leapCount} (§25, max ${maxLeapsIn10})`,
          severity: 'warning'
        });
      }
    }
  }

  // §32D — Stagnation check (5 consecutive notes within a 2nd)
  if (prevNotes.length >= 4) {
    const recentNotes = [...prevNotes.slice(-4).map(n => n.midi), candidateMidi];
    const minMidi = Math.min(...recentNotes);
    const maxMidi = Math.max(...recentNotes);
    if (maxMidi - minMidi <= 2 && recentNotes.length >= 5) {
      violations.push({
        rule: 'stagnation',
        description: '5 consecutive notes within a 2nd interval — melody is stagnant (§32D)',
        severity: 'warning'
      });
    }
  }

  // Melody range: total span of voice should stay within an octave, never exceed a 10th
  if (prevNotes.length > 0) {
    const allMidi = [...prevNotes.map(n => n.midi), candidateMidi];
    const voiceMin = Math.min(...allMidi);
    const voiceMax = Math.max(...allMidi);
    const voiceRange = voiceMax - voiceMin;

    if (voiceRange > MELODY_RANGE_MAX) {
      violations.push({
        rule: 'melody-range-exceeded',
        description: `Melody range of ${voiceRange} semitones exceeds a 10th (max ${MELODY_RANGE_MAX}). Keep the voice within a narrower range.`,
        severity: 'error'
      });
    } else if (voiceRange > MELODY_RANGE_IDEAL) {
      violations.push({
        rule: 'melody-range-wide',
        description: `Melody range of ${voiceRange} semitones exceeds an octave. Prefer staying within an octave.`,
        severity: 'warning'
      });
    }
  }

  // ──────────────────────────────────────────────────────────
  // HARMONIC RULES (between voice pairs)
  // ──────────────────────────────────────────────────────────

  for (const other of otherVoices) {
    const otherNoteAtBeat = getOtherNoteAtBeat(other, beatIndex, species, voiceId);
    if (!otherNoteAtBeat) continue;

    const verticalInterval = getIntervalClass(candidateMidi, otherNoteAtBeat.midi);
    const absVertical = Math.abs(candidateMidi - otherNoteAtBeat.midi);
    const pairInvolvesBass = involvesBass(voiceId, other.id);
    const pairIsOuter = isOuterVoicePair(voiceId, other.id, voices);

    // §50 — Voice crossing
    // With CF (bass): error. Between counterpoint voices: warning (guitar voices interleave freely)
    const voiceIsAbove = voiceId !== 'cf' && (voiceId > other.id || other.id === 'cf');
    const crossingSeverity = pairInvolvesBass ? 'error' : 'warning';
    if (voiceIsAbove && candidateMidi < otherNoteAtBeat.midi) {
      violations.push({
        rule: 'voice-crossing',
        description: `Voice crossing with ${other.id} — your voice should be above (§50)`,
        severity: crossingSeverity
      });
    }
    if (!voiceIsAbove && candidateMidi > otherNoteAtBeat.midi) {
      violations.push({
        rule: 'voice-crossing',
        description: `Voice crossing with ${other.id} — your voice should be below (§50)`,
        severity: crossingSeverity
      });
    }

    // §53 — Unison rules: only allowed on downbeat of first/last measure
    if (verticalInterval === 0 && absVertical === 0) {
      const isFirstBeat = beatIndex === 0;
      const isLastBeat = totalBeats > 0 && beatIndex === totalBeats - 1;
      if (!isFirstBeat && !isLastBeat) {
        violations.push({
          rule: 'unison-restriction',
          description: `Unison with ${other.id} is only allowed at the beginning or end (§53)`,
          severity: 'error'
        });
      }
    }

    // §54 — Harmonic P4 with bass
    if (verticalInterval === 5 && pairInvolvesBass) {
      // P4 with bass is dissonant when both notes are chord tones
      // In 1st species all notes are chord tones; for others, check strong beat
      const isChordToneBeat = species === 1 ||
        (species === 2 && beatIndex % 2 === 0) ||
        (species === 3 && beatIndex % 4 === 0) ||
        (species === 4 && beatIndex % 2 === 0);
      if (isChordToneBeat) {
        violations.push({
          rule: 'p4-with-bass',
          description: `Perfect 4th with bass is dissonant on a chord-tone beat (§54)`,
          severity: 'error'
        });
      }
    }

    // §55 — Harmonic tritone with bass
    if (verticalInterval === 6 && pairInvolvesBass) {
      violations.push({
        rule: 'tritone-with-bass',
        description: `Harmonic tritone with bass is forbidden (§55)`,
        severity: 'error'
      });
    }

    // Motion-based checks (need previous beat data)
    if (hasPrev) {
      const prevVoiceBeat = beatIndex - 1;
      const prevOtherNote = getOtherNoteAtBeat(other, prevVoiceBeat, species, voiceId);

      if (prevOtherNote) {
        const motion = getMotionType(prevMidi, candidateMidi, prevOtherNote.midi, otherNoteAtBeat.midi);
        const prevVertical = getIntervalClass(prevMidi, prevOtherNote.midi);

        // §42 — Consecutive 5ths or 8ves (prohibited in ALL motion types)
        // P5 → P5 in same voice pair = forbidden (any motion)
        if (verticalInterval === 7 && prevVertical === 7) {
          violations.push({
            rule: 'consecutive-fifths',
            description: `Consecutive perfect 5ths with ${other.id} — forbidden even in contrary motion (§42)`,
            severity: 'error'
          });
        }
        // Unison/P8 → Unison/P8 in same voice pair = forbidden
        // (unison and octave treated as same category per §42)
        if (verticalInterval === 0 && prevVertical === 0) {
          violations.push({
            rule: 'consecutive-octaves',
            description: `Consecutive octaves/unisons with ${other.id} — forbidden even in contrary motion (§42)`,
            severity: 'error'
          });
        }

        // §44 — Similar motion to P5 or P8 between outer voices: PROHIBITED
        if (motion === MOTION.SIMILAR && isPerfectConsonance(verticalInterval)) {
          if (pairIsOuter) {
            violations.push({
              rule: 'similar-to-perfect-outer',
              description: `Similar motion to ${INTERVAL_NAMES[verticalInterval]} between outer voices is forbidden (§44)`,
              severity: 'error'
            });
          } else {
            // §45 — Between non-outer voices: allowed if one voice moves stepwise
            const activeStep = Math.abs(candidateMidi - prevMidi);
            const otherStep = Math.abs(otherNoteAtBeat.midi - prevOtherNote.midi);
            const oneMovesStepwise = activeStep <= 2 || otherStep <= 2;
            if (!oneMovesStepwise) {
              violations.push({
                rule: 'similar-to-perfect-both-leap',
                description: `Similar motion to ${INTERVAL_NAMES[verticalInterval]} with ${other.id}: at least one voice should move stepwise (§45)`,
                severity: 'warning'
              });
            }
          }
        }

        // §53B — Similar motion to unison is prohibited
        if (motion === MOTION.SIMILAR && verticalInterval === 0) {
          const isLastBeat = totalBeats > 0 && beatIndex === totalBeats - 1;
          // Exception: similar motion to unison on last beat if higher voice moves stepwise
          const higherVoiceStepwise = voiceIsAbove
            ? Math.abs(candidateMidi - prevMidi) <= 2
            : Math.abs(otherNoteAtBeat.midi - prevOtherNote.midi) <= 2;
          if (!(isLastBeat && higherVoiceStepwise)) {
            violations.push({
              rule: 'similar-to-unison',
              description: `Similar motion to unison with ${other.id} is forbidden (§53)`,
              severity: 'error'
            });
          }
        }

        // §40 — Consecutive 3rds, 4ths, or 6ths (max 3)
        // Check if we're building up consecutive same-type intervals
        const intervalCategory = getIntervalCategory(verticalInterval);
        if (intervalCategory && intervalCategory === getIntervalCategory(prevVertical)) {
          let consecutiveCount = 2; // current + previous
          // Look back further in the voice history
          for (let i = prevNotes.length - 2; i >= 0; i--) {
            const histNote = prevNotes[i];
            const histBeat = i; // voice beat index for this note
            const histOther = getOtherNoteAtBeat(other, histBeat, species, voiceId);
            if (!histOther) break;
            const histInterval = getIntervalClass(histNote.midi, histOther.midi);
            if (getIntervalCategory(histInterval) === intervalCategory) {
              consecutiveCount++;
            } else {
              break;
            }
          }
          if (consecutiveCount > 3) {
            violations.push({
              rule: 'too-many-consecutive-intervals',
              description: `More than 3 consecutive ${intervalCategory}s with ${other.id} (§40). Count: ${consecutiveCount}`,
              severity: 'warning'
            });
          }
        }

        // §46 — Consecutive 2nds should be avoided
        if ((verticalInterval === 1 || verticalInterval === 2) &&
            (prevVertical === 1 || prevVertical === 2)) {
          violations.push({
            rule: 'consecutive-seconds',
            description: `Consecutive 2nds with ${other.id} should be avoided (§46)`,
            severity: 'warning'
          });
        }

        // §46B — Consecutive 7ths or 9ths: only in non-outer voices
        const is7thOr9th = verticalInterval === 10 || verticalInterval === 11;
        const prev7thOr9th = prevVertical === 10 || prevVertical === 11;
        if (is7thOr9th && prev7thOr9th && pairIsOuter) {
          violations.push({
            rule: 'consecutive-7ths-9ths-outer',
            description: `Consecutive 7ths/9ths between outer voices with ${other.id} (§46)`,
            severity: 'warning'
          });
        }
      }
    }
  }

  return violations;
}

// Categorize intervals for §40 consecutive interval checking
function getIntervalCategory(intervalClass) {
  if (intervalClass === 3 || intervalClass === 4) return '3rd';
  if (intervalClass === 5) return '4th';
  if (intervalClass === 8 || intervalClass === 9) return '6th';
  return null;
}

// ── Species-Specific Rule Checkers ──────────────────────────────────────────

export function checkFirstSpecies(voices, beatIndex, candidateMidi, voiceId, totalBeats, ctx = {}) {
  const violations = [];
  const { species = 1 } = ctx;
  const otherVoices = voices.filter(v => v.id !== voiceId && v.notes.length > 0);

  for (const other of otherVoices) {
    const otherNote = getOtherNoteAtBeat(other, beatIndex, species, voiceId);
    if (!otherNote) continue;

    const intervalClass = getIntervalClass(candidateMidi, otherNote.midi);
    const pairInvolvesBass = involvesBass(voiceId, other.id);

    const isFirstBeat = beatIndex === 0;
    const isLastBeat = totalBeats > 0 && beatIndex === totalBeats - 1;

    // §57 — First and last beats must be perfect consonances (with CF only)
    if ((isFirstBeat || isLastBeat) && pairInvolvesBass) {
      if (!isPerfectConsonance(intervalClass)) {
        violations.push({
          rule: 'first-last-perfect',
          description: `${isFirstBeat ? 'First' : 'Last'} interval with CF must be a perfect consonance (unison, P5, or octave) (§57)`,
          severity: 'error'
        });
      }
    } else {
      // All other intervals must be consonant (P4 context-dependent)
      if (!isConsonant(intervalClass, pairInvolvesBass)) {
        violations.push({
          rule: 'dissonant-interval',
          description: `Dissonant interval (${INTERVAL_NAMES[intervalClass]}) with ${other.id} not allowed in 1st species`,
          severity: 'error'
        });
      }
    }
  }

  return violations;
}

export function checkSecondSpecies(voices, beatIndex, candidateMidi, voiceId, isStrongBeat, totalBeats, ctx = {}) {
  const violations = [];
  const { species = 2 } = ctx;
  const activeVoice = voices.find(v => v.id === voiceId);
  const otherVoices = voices.filter(v => v.id !== voiceId && v.notes.length > 0);

  for (const other of otherVoices) {
    const otherNote = getOtherNoteAtBeat(other, beatIndex, species, voiceId);
    if (!otherNote) continue;

    const intervalClass = getIntervalClass(candidateMidi, otherNote.midi);
    const pairInvolvesBass = involvesBass(voiceId, other.id);

    if (isStrongBeat) {
      // Strong beats must be consonant
      if (!isConsonant(intervalClass, pairInvolvesBass)) {
        violations.push({
          rule: 'strong-beat-dissonance',
          description: `Dissonant interval (${INTERVAL_NAMES[intervalClass]}) on strong beat with ${other.id}`,
          severity: 'error'
        });
      }

      // First and last strong beats must be perfect (with CF only)
      const isFirst = beatIndex === 0;
      const isLast = totalBeats > 0 && beatIndex >= totalBeats - 2;
      if ((isFirst || isLast) && pairInvolvesBass && !isPerfectConsonance(intervalClass)) {
        violations.push({
          rule: 'first-last-perfect',
          description: `${isFirst ? 'First' : 'Last'} interval with CF must be a perfect consonance (§57)`,
          severity: 'error'
        });
      }
    } else {
      // §66 — Weak beats: dissonance allowed only as passing tone (step in AND step out)
      if (!isConsonant(intervalClass, pairInvolvesBass)) {
        if (activeVoice && activeVoice.notes.length > 0) {
          const prevMidi = activeVoice.notes[activeVoice.notes.length - 1].midi;
          const stepIn = Math.abs(candidateMidi - prevMidi);
          if (stepIn > 2) {
            violations.push({
              rule: 'dissonance-not-passing',
              description: 'Weak-beat dissonance must be approached by step (passing tone) (§66)',
              severity: 'error'
            });
          }
        }
      }
    }
  }

  return violations;
}

export function checkThirdSpecies(voices, beatIndex, candidateMidi, voiceId, subdivisionIndex, totalBeats, ctx = {}) {
  const violations = [];
  const { species = 3 } = ctx;
  const activeVoice = voices.find(v => v.id === voiceId);
  const otherVoices = voices.filter(v => v.id !== voiceId && v.notes.length > 0);

  for (const other of otherVoices) {
    const otherNote = getOtherNoteAtBeat(other, beatIndex, species, voiceId);
    if (!otherNote) continue;

    const intervalClass = getIntervalClass(candidateMidi, otherNote.midi);
    const pairInvolvesBass = involvesBass(voiceId, other.id);

    if (subdivisionIndex === 0) {
      // First note of each group must be consonant
      if (!isConsonant(intervalClass, pairInvolvesBass)) {
        violations.push({
          rule: 'downbeat-dissonance',
          description: `First note of group must be consonant (got ${INTERVAL_NAMES[intervalClass]}) with ${other.id}`,
          severity: 'error'
        });
      }

      // §57 — First and last groups: perfect consonance (with CF only)
      if (pairInvolvesBass) {
        const cfBeat = getCfBeat(beatIndex, species);
        const isFirst = cfBeat === 0;
        const cfLength = other.id === 'cf' ? other.notes.length : Math.ceil(totalBeats / 4);
        const isLast = cfBeat === cfLength - 1;
        if ((isFirst || isLast) && !isPerfectConsonance(intervalClass)) {
          violations.push({
            rule: 'first-last-perfect',
            description: `${isFirst ? 'First' : 'Last'} interval with CF must be a perfect consonance (§57)`,
            severity: 'error'
          });
        }
      }
    } else {
      // §66 — Non-first notes: dissonance allowed as passing/neighbor tones (must move by step)
      if (!isConsonant(intervalClass, pairInvolvesBass) && activeVoice && activeVoice.notes.length > 0) {
        const prevMidi = activeVoice.notes[activeVoice.notes.length - 1].midi;
        const stepIn = Math.abs(candidateMidi - prevMidi);
        if (stepIn > 2) {
          violations.push({
            rule: 'dissonance-not-stepwise',
            description: `Dissonance on weak beat must be approached by step (§66)`,
            severity: 'error'
          });
        }
      }
    }
  }

  return violations;
}

export function checkFourthSpecies(voices, beatIndex, candidateMidi, voiceId, isSuspension, totalBeats, ctx = {}) {
  const violations = [];
  const { species = 4 } = ctx;
  const activeVoice = voices.find(v => v.id === voiceId);
  const otherVoices = voices.filter(v => v.id !== voiceId && v.notes.length > 0);

  const isStrongBeat = beatIndex % 2 === 0;

  for (const other of otherVoices) {
    const otherNote = getOtherNoteAtBeat(other, beatIndex, species, voiceId);
    if (!otherNote) continue;

    const intervalClass = getIntervalClass(candidateMidi, otherNote.midi);
    const pairInvolvesBass = involvesBass(voiceId, other.id);

    if (isSuspension && isStrongBeat) {
      // §61-62 — Suspension on strong beat: dissonance is allowed (held from previous)
      // Resolution will be validated when the resolution note is placed
    } else if (isStrongBeat && !isSuspension) {
      // Non-suspension strong beats must be consonant
      if (!isConsonant(intervalClass, pairInvolvesBass)) {
        violations.push({
          rule: 'strong-beat-dissonance',
          description: `Non-suspension strong beat must be consonant with ${other.id}`,
          severity: 'error'
        });
      }
    } else {
      // Weak beats (preparation/resolution)
      // §64 — If previous was a dissonant suspension, this must resolve down by step
      if (activeVoice && activeVoice.notes.length > 0) {
        const prevMidi = activeVoice.notes[activeVoice.notes.length - 1].midi;
        const prevIntervalClass = getIntervalClass(prevMidi, otherNote.midi);

        if (!isConsonant(prevIntervalClass, pairInvolvesBass)) {
          const resolution = candidateMidi - prevMidi;
          // §61 — Downward resolution by step
          if (resolution > 0 || Math.abs(resolution) > 2) {
            violations.push({
              rule: 'suspension-resolution',
              description: 'Suspension must resolve downward by step (§61/§64)',
              severity: 'error'
            });
          }
        }
      }

      // §63 — Weak beat (preparation) must be consonant
      if (!isConsonant(intervalClass, pairInvolvesBass)) {
        violations.push({
          rule: 'preparation-consonant',
          description: `Preparation (weak beat) must be consonant with ${other.id} (§63)`,
          severity: 'error'
        });
      }
    }

    // §57 — First and last must be perfect (with CF only)
    if (pairInvolvesBass) {
      const isFirst = beatIndex === 0;
      const isLast = totalBeats > 0 && beatIndex >= totalBeats - 2;
      if ((isFirst || isLast) && !isPerfectConsonance(intervalClass)) {
        violations.push({
          rule: 'first-last-perfect',
          description: `${isFirst ? 'First' : 'Last'} interval with CF must be a perfect consonance (§57)`,
          severity: 'error'
        });
      }
    }
  }

  return violations;
}

export function checkFifthSpecies(voices, beatIndex, candidateMidi, voiceId, rhythmicContext, totalBeats, ctx = {}) {
  const { subdivisionRatio, isSuspension, isStrongBeat, subdivisionIndex } = rhythmicContext;

  if (isSuspension) {
    return checkFourthSpecies(voices, beatIndex, candidateMidi, voiceId, true, totalBeats, { species: 5 });
  }
  if (subdivisionRatio === 1) {
    return checkFirstSpecies(voices, beatIndex, candidateMidi, voiceId, totalBeats, { species: 5 });
  }
  if (subdivisionRatio === 2) {
    return checkSecondSpecies(voices, beatIndex, candidateMidi, voiceId, isStrongBeat, totalBeats, { species: 5 });
  }
  if (subdivisionRatio === 4) {
    return checkThirdSpecies(voices, beatIndex, candidateMidi, voiceId, subdivisionIndex, totalBeats, { species: 5 });
  }

  return checkFirstSpecies(voices, beatIndex, candidateMidi, voiceId, totalBeats, { species: 5 });
}

// ── Validation Orchestrator ─────────────────────────────────────────────────

export function validateCandidate(state, candidateMidi) {
  const { species, voices, currentBeat, activeVoiceId } = state;
  const cfVoice = voices.find(v => v.id === 'cf');
  const totalCfBeats = cfVoice ? cfVoice.notes.length : 0;

  // Compute total beats for the active voice based on species ratio
  let totalBeats = totalCfBeats;
  let isStrongBeat = true;
  let subdivisionIndex = 0;

  if (species === 2) {
    totalBeats = totalCfBeats * 2;
    isStrongBeat = currentBeat % 2 === 0;
  } else if (species === 3) {
    totalBeats = totalCfBeats * 4;
    subdivisionIndex = currentBeat % 4;
  } else if (species === 4) {
    totalBeats = totalCfBeats * 2;
    isStrongBeat = currentBeat % 2 === 0;
  }

  const ctx = { species, totalBeats };

  // Universal rules (melodic + harmonic motion checks)
  const universalViolations = checkUniversalRules(voices, currentBeat, candidateMidi, activeVoiceId, ctx);

  // Species-specific rules (consonance/dissonance on beats)
  let speciesViolations = [];
  switch (species) {
    case 1:
      speciesViolations = checkFirstSpecies(voices, currentBeat, candidateMidi, activeVoiceId, totalBeats, ctx);
      break;
    case 2:
      speciesViolations = checkSecondSpecies(voices, currentBeat, candidateMidi, activeVoiceId, isStrongBeat, totalBeats, ctx);
      break;
    case 3:
      speciesViolations = checkThirdSpecies(voices, currentBeat, candidateMidi, activeVoiceId, subdivisionIndex, totalBeats, ctx);
      break;
    case 4:
      speciesViolations = checkFourthSpecies(voices, currentBeat, candidateMidi, activeVoiceId, false, totalBeats, ctx);
      break;
    case 5:
      speciesViolations = checkFifthSpecies(voices, currentBeat, candidateMidi, activeVoiceId, {
        subdivisionRatio: 1, isSuspension: false, isStrongBeat: true, subdivisionIndex: 0
      }, totalBeats, ctx);
      break;
    default:
      speciesViolations = checkFirstSpecies(voices, currentBeat, candidateMidi, activeVoiceId, totalBeats, ctx);
  }

  return [...universalViolations, ...speciesViolations];
}

// ── Valid Note Finder ────────────────────────────────────────────────────────

export function findValidNextNotes(state) {
  const results = [];
  const activeVoice = state.voices.find(v => v.id === state.activeVoiceId);
  const scaleFilter = state.scalePitchClasses || null;
  const isCounterpointVoice = state.activeVoiceId !== 'cf';

  // Guitar proximity: find the CF note at the current beat
  const cfVoice = state.voices.find(v => v.id === 'cf');
  const cfBeatIdx = getCfBeat(state.currentBeat, state.species);
  const cfNote = cfVoice?.notes[cfBeatIdx] || null;
  const cfFret = cfNote?.fretIndex;

  for (let si = 0; si < FRETBOARD_NOTES.length; si++) {
    // Counterpoint voices must use strings 0-3 (not CF strings 4-5)
    // so both can be fingered simultaneously on the guitar
    if (isCounterpointVoice && CF_STRINGS.includes(si)) continue;

    for (let fi = 0; fi < FRETBOARD_NOTES[si].length; fi++) {
      // Guitar proximity: stay within MAX_FRET_SPAN of the CF note's fret
      if (isCounterpointVoice && cfFret != null) {
        if (Math.abs(fi - cfFret) > MAX_FRET_SPAN) continue;
      }

      const midi = fretToMidi(si, fi);

      // Scale constraint: only allow notes in the key
      if (scaleFilter && !scaleFilter.includes(midi % 12)) continue;

      const violations = validateCandidate(state, midi);

      const errors = violations.filter(v => v.severity === 'error');
      const warnings = violations.filter(v => v.severity === 'warning');

      if (errors.length === 0) {
        let score = 50;

        // Guitar proximity bonus: closer to CF fret = higher score
        if (isCounterpointVoice && cfFret != null) {
          const fretDist = Math.abs(fi - cfFret);
          if (fretDist <= 1) score += 25;
          else if (fretDist <= 2) score += 20;
          else if (fretDist <= 3) score += 10;
        }

        // §37 — Prefer contrary motion (+15)
        const otherVoices = state.voices.filter(v => v.id !== state.activeVoiceId && v.notes.length > 0);
        for (const other of otherVoices) {
          if (activeVoice && activeVoice.notes.length > 0 && state.currentBeat > 0) {
            const prevActive = activeVoice.notes[activeVoice.notes.length - 1].midi;
            const cfBeat = getCfBeat(state.currentBeat, state.species);
            const prevCfBeat = getCfBeat(state.currentBeat - 1, state.species);
            const prevOther = other.notes[Math.min(prevCfBeat, other.notes.length - 1)];
            const currOther = other.notes[Math.min(cfBeat, other.notes.length - 1)];
            if (prevOther && currOther) {
              const motion = getMotionType(prevActive, midi, prevOther.midi, currOther.midi);
              if (motion === MOTION.CONTRARY) score += 15;
              else if (motion === MOTION.OBLIQUE) score += 5;
            }
          }
        }

        // Prefer stepwise motion (+20)
        if (activeVoice && activeVoice.notes.length > 0) {
          const prevMidi = activeVoice.notes[activeVoice.notes.length - 1].midi;
          const step = Math.abs(midi - prevMidi);
          if (step <= 2 && step > 0) score += 20;
          else if (step <= 4) score += 10;
        }

        // Prefer imperfect consonances (+15)
        for (const other of otherVoices) {
          const cfBeat = getCfBeat(state.currentBeat, state.species);
          const otherNote = other.notes[Math.min(cfBeat, other.notes.length - 1)];
          if (otherNote) {
            const ic = getIntervalClass(midi, otherNote.midi);
            if (IMPERFECT_CONSONANCES.has(ic)) score += 15;
          }
        }

        // Penalize warnings (-5 each)
        score -= warnings.length * 5;

        results.push({
          stringIndex: si,
          fretIndex: fi,
          midi,
          noteName: midiToNoteName(midi),
          warnings,
          score
        });
      }
    }
  }

  results.sort((a, b) => b.score - a.score);
  return results;
}

// ── Auto-Generate ───────────────────────────────────────────────────────────

export function autoGenerateLine(state, maxAttempts = 5000) {
  const cfVoice = state.voices.find(v => v.id === 'cf');
  if (!cfVoice || cfVoice.notes.length === 0) return null;

  let totalBeats = cfVoice.notes.length;
  if (state.species === 2 || state.species === 4) totalBeats *= 2;
  if (state.species === 3) totalBeats *= 4;

  const simState = JSON.parse(JSON.stringify(state));
  const activeVoice = simState.voices.find(v => v.id === simState.activeVoiceId);
  activeVoice.notes = [];
  simState.currentBeat = 0;

  const noteStack = [];
  let attempts = 0;

  while (simState.currentBeat < totalBeats && attempts < maxAttempts) {
    attempts++;
    const validNotes = findValidNextNotes(simState);

    if (validNotes.length === 0) {
      if (noteStack.length === 0) return null;
      noteStack.pop();
      activeVoice.notes.pop();
      simState.currentBeat--;
      continue;
    }

    // Pick from top scored notes with some randomness
    const topN = validNotes.slice(0, Math.min(5, validNotes.length));
    const pick = topN[Math.floor(Math.random() * topN.length)];

    const note = {
      noteName: pick.noteName,
      midi: pick.midi,
      stringIndex: pick.stringIndex,
      fretIndex: pick.fretIndex
    };

    activeVoice.notes.push(note);
    noteStack.push(note);
    simState.currentBeat++;
  }

  if (simState.currentBeat < totalBeats) return null;
  return activeVoice.notes;
}

// ── Cantus Firmus Helpers ───────────────────────────────────────────────────

export function parseCantusInput(input) {
  const errors = [];
  const notes = [];
  const tokens = input.trim().split(/\s+/).filter(Boolean);

  if (tokens.length === 0) {
    return { notes: [], errors: ['No notes entered'] };
  }

  let prevMidi = null;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const match = token.match(/^([A-Ga-g][#b]?)(\d)?$/);
    if (!match) {
      errors.push(`Invalid note: "${token}"`);
      continue;
    }

    let noteName = match[1].charAt(0).toUpperCase() + match[1].slice(1);
    noteName = normalizeNote(noteName);
    let octave = match[2] ? parseInt(match[2]) : null;

    if (octave === null) {
      if (prevMidi === null) {
        octave = 3;
      } else {
        const semitone = noteToSemitone(noteName);
        let bestOctave = 3;
        let bestDist = Infinity;
        for (let o = 2; o <= 5; o++) {
          const midi = (o + 1) * 12 + semitone;
          const dist = Math.abs(midi - prevMidi);
          if (dist < bestDist) {
            bestDist = dist;
            bestOctave = o;
          }
        }
        octave = bestOctave;
      }
    }

    const midi = noteNameToMidi(noteName, octave);
    if (midi === null) {
      errors.push(`Cannot resolve note: "${token}"`);
      continue;
    }

    const position = findFretPosition(noteName, midi, CF_STRINGS);

    notes.push({
      noteName,
      midi,
      octave,
      stringIndex: position ? position.stringIndex : null,
      fretIndex: position ? position.fretIndex : null
    });

    prevMidi = midi;
  }

  return { notes, errors };
}

function findFretPosition(noteName, targetMidi, allowedStrings) {
  let best = null;
  let bestDist = Infinity;

  for (let si = 0; si < FRETBOARD_NOTES.length; si++) {
    if (allowedStrings && !allowedStrings.includes(si)) continue;
    for (let fi = 0; fi < FRETBOARD_NOTES[si].length; fi++) {
      const midi = fretToMidi(si, fi);
      if (midi === targetMidi) {
        if (!best || fi < best.fretIndex) {
          best = { stringIndex: si, fretIndex: fi };
        }
      }
    }
  }

  if (!best) {
    for (let si = 0; si < FRETBOARD_NOTES.length; si++) {
      if (allowedStrings && !allowedStrings.includes(si)) continue;
      for (let fi = 0; fi < FRETBOARD_NOTES[si].length; fi++) {
        const midi = fretToMidi(si, fi);
        const dist = Math.abs(midi - targetMidi);
        if (dist < bestDist) {
          bestDist = dist;
          best = { stringIndex: si, fretIndex: fi };
        }
      }
    }
  }

  return best;
}

// ── Cantus Firmus Generator ──────────────────────────────────────────────

export function generateCantusFirmus(length = 10, scaleType = 'major', rootNote = 'C') {
  length = Math.max(8, Math.min(16, length));

  const rootSemitone = noteToSemitone(rootNote);
  let startMidi = null;
  for (let octave = 1; octave <= 5; octave++) {
    const midi = (octave + 1) * 12 + rootSemitone;
    if (midi >= CF_MIDI_MIN && midi <= CF_MIDI_MAX) {
      startMidi = midi;
      break;
    }
  }
  if (startMidi === null) startMidi = CF_MIDI_MIN;

  const scaleSteps = SCALES[scaleType] || SCALES.major;
  const rootClass = startMidi % 12;
  const diatonicPitches = [];
  for (let octave = 1; octave <= 4; octave++) {
    for (const step of scaleSteps) {
      const midi = (octave + 1) * 12 + ((rootClass + step) % 12);
      if (midi >= CF_MIDI_MIN && midi <= CF_MIDI_MAX) {
        diatonicPitches.push(midi);
      }
    }
  }
  const pitchSet = [...new Set(diatonicPitches)].sort((a, b) => a - b);

  const maxAttempts = 200;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const melody = [startMidi];
    let prevLeap = 0;

    for (let i = 1; i < length - 1; i++) {
      const prev = melody[melody.length - 1];
      const prevIdx = pitchSet.indexOf(prev);

      const candidates = [];
      for (let offset = -4; offset <= 4; offset++) {
        if (offset === 0) continue;
        const idx = prevIdx + offset;
        if (idx < 0 || idx >= pitchSet.length) continue;
        const p = pitchSet[idx];
        if (p === prev) continue;
        const interval = p - prev;
        const isStep = Math.abs(offset) <= 1;
        let weight = isStep ? 6 : (Math.abs(offset) === 2 ? 3 : (Math.abs(offset) === 3 ? 2 : 1));

        if (prevLeap !== 0 && Math.sign(interval) !== -Math.sign(prevLeap)) {
          weight = isStep ? 1 : 0;
        }
        if (prevLeap !== 0 && Math.sign(interval) === -Math.sign(prevLeap) && isStep) {
          weight = 8;
        }

        // Penalize pitches used in the last 3 notes to encourage variety
        const recentPitches = melody.slice(-3);
        if (recentPitches.includes(p)) {
          weight = Math.max(0, weight - 3);
        }

        for (let w = 0; w < weight; w++) candidates.push(p);
      }

      if (candidates.length === 0) break;
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      prevLeap = Math.abs(chosen - prev) > 2 ? (chosen - prev) : 0;
      melody.push(chosen);
    }

    if (melody.length < length - 1) continue;

    const lastNote = melody[melody.length - 1];
    let endNote = null;
    let endDist = Infinity;
    for (const p of pitchSet) {
      if (p % 12 === startMidi % 12) {
        const d = Math.abs(p - lastNote);
        if (d < endDist && d <= 4) {
          endDist = d;
          endNote = p;
        }
      }
    }
    if (endNote === null) continue;
    melody.push(endNote);

    // §32 — Single climax, no repeated notes
    const maxMidi = Math.max(...melody);
    if (melody.filter(m => m === maxMidi).length > 1) continue;
    let hasRepeat = false;
    for (let i = 1; i < melody.length; i++) {
      if (melody[i] === melody[i - 1]) { hasRepeat = true; break; }
    }
    if (hasRepeat) continue;

    // §27 — Check all melodic intervals are allowed
    let hasInvalidInterval = false;
    for (let i = 1; i < melody.length; i++) {
      const interval = Math.abs(melody[i] - melody[i - 1]);
      if (!ALLOWED_MELODIC_INTERVALS.has(interval)) {
        hasInvalidInterval = true;
        break;
      }
    }
    if (hasInvalidInterval) continue;

    const notes = melody.map(midi => {
      const noteName = midiToNoteName(midi);
      const pos = findFretPosition(noteName, midi, CF_STRINGS);
      return {
        noteName,
        midi,
        stringIndex: pos ? pos.stringIndex : null,
        fretIndex: pos ? pos.fretIndex : null
      };
    });

    return notes;
  }

  // Fallback
  const fallback = [40, 43, 45, 47, 48, 47, 45, 43, 40];
  return fallback.slice(0, length).map(midi => {
    const noteName = midiToNoteName(midi);
    const pos = findFretPosition(noteName, midi, CF_STRINGS);
    return { noteName, midi, stringIndex: pos?.stringIndex ?? null, fretIndex: pos?.fretIndex ?? null };
  });
}

export function validateCantusFirmus(notes) {
  const violations = [];

  if (notes.length < 8) {
    violations.push({ rule: 'cf-too-short', description: 'Cantus firmus should have at least 8 notes', severity: 'warning' });
  }
  if (notes.length > 16) {
    violations.push({ rule: 'cf-too-long', description: 'Cantus firmus should have at most 16 notes', severity: 'warning' });
  }

  // Should start and end on the same note (same pitch class)
  if (notes.length >= 2) {
    const firstClass = notes[0].midi % 12;
    const lastClass = notes[notes.length - 1].midi % 12;
    if (firstClass !== lastClass) {
      violations.push({ rule: 'cf-start-end', description: 'Cantus firmus should start and end on the same note', severity: 'warning' });
    }
  }

  // §32 — Single climax
  if (notes.length >= 3) {
    const maxMidi = Math.max(...notes.map(n => n.midi));
    const climaxCount = notes.filter(n => n.midi === maxMidi).length;
    if (climaxCount > 1) {
      violations.push({ rule: 'cf-single-climax', description: 'Cantus firmus should have a single highest note (climax) (§32)', severity: 'warning' });
    }
  }

  // §31 — No repeated notes
  for (let i = 1; i < notes.length; i++) {
    if (notes[i].midi === notes[i - 1].midi) {
      violations.push({ rule: 'cf-repeated-note', description: `Repeated note at position ${i + 1} (§31)`, severity: 'warning' });
      break;
    }
  }

  // §27 — Check melodic intervals
  for (let i = 1; i < notes.length; i++) {
    const interval = Math.abs(notes[i].midi - notes[i - 1].midi);
    if (!ALLOWED_MELODIC_INTERVALS.has(interval)) {
      violations.push({
        rule: 'cf-invalid-interval',
        description: `Invalid melodic interval of ${interval} semitones at position ${i + 1} (§27)`,
        severity: 'warning'
      });
    }
  }

  // §24 — Check for mostly stepwise motion
  let leapCount = 0;
  for (let i = 1; i < notes.length; i++) {
    if (Math.abs(notes[i].midi - notes[i - 1].midi) > 2) {
      leapCount++;
    }
  }
  if (notes.length > 2 && leapCount > Math.floor(notes.length / 3)) {
    violations.push({ rule: 'cf-too-many-leaps', description: 'Cantus firmus has too many leaps; prefer stepwise motion (§24)', severity: 'warning' });
  }

  return violations;
}
