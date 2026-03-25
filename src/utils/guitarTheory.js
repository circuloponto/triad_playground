/**
 * Guitar Theory Utility
 * Handles mapping of abstract musical concepts (chords, intervals) to the physical fretboard.
 */

import { Note, Interval, Chord } from '@tonaljs/tonal';
import { FRETBOARD_DATA } from './fretboardData.js';
import { areEnharmonic, findChordPositions, filterByFretSpan, getStringSetsForVoices } from './fretboardUtils.js';

/**
 * VOICING DICTIONARY
 * Defines standard guitar voicings by their SCALE DEGREES and string grouping.
 */
export const VOICING_DICTIONARY = {
    // --- TRIADS (Close Position) ---
    'Triad (Root Position)': {
        type: 'triad',
        degrees: [1, 3, 5],
        numVoices: 3
    },
    'Triad (1st Inversion)': {
        type: 'triad',
        degrees: [3, 5, 1], // 3rd in bass
        numVoices: 3
    },
    'Triad (2nd Inversion)': {
        type: 'triad',
        degrees: [5, 1, 3], // 5th in bass
        numVoices: 3
    },

    // --- DROP 2 VOICINGS ---
    'Drop 2 (Root Position)': {
        type: 'drop2',
        degrees: [1, 5, 7, 3],
        numVoices: 4
    },
    'Drop 2 (1st Inversion)': {
        type: 'drop2',
        degrees: [3, 7, 1, 5],
        numVoices: 4
    },
    'Drop 2 (2nd Inversion)': {
        type: 'drop2',
        degrees: [5, 1, 3, 7],
        numVoices: 4
    },
    'Drop 2 (3rd Inversion)': {
        type: 'drop2',
        degrees: [7, 3, 5, 1],
        numVoices: 4
    },

    // --- SHELL VOICINGS ---
    'Shell (E String Root)': {
        type: 'shell',
        degrees: [1, 7, 3],
        numVoices: 3,
        stringSets: [[5, 3, 2]]
    },
    'Shell (A String Root)': {
        type: 'shell',
        degrees: [1, 3, 7],
        numVoices: 3,
        stringSets: [[4, 3, 2]]
    }
};

/**
 * Get abstract notes for a chord from Tonal (Authoritative Source)
 */
export function getChordNotes(root, type) {
    let tonalType = type;
    if (type === 'minor') tonalType = 'm';
    if (type === 'major') tonalType = 'M';
    if (type === 'dim') tonalType = 'dim';

    const chordName = root + tonalType;
    const chord = Chord.get(chordName);

    if (chord.empty) {
        console.warn(`getChordNotes: Tonal could not find chord '${chordName}'`);
        return [];
    }
    return chord.notes;
}

/**
 * Find ALL positions of the given notes on the fretboard.
 */
export function getAllNotePositions(notes) {
    const positions = [];
    const notePCs = notes.map(n => Note.pitchClass(n));

    FRETBOARD_DATA.forEach((stringNotes, stringIndex) => {
        stringNotes.forEach((note, fret) => {
            if (notePCs.some(pc => areEnharmonic(note, pc))) {
                positions.push({ string: stringIndex, fret, note });
            }
        });
    });

    return positions;
}

/**
 * Finds positions for a specific voicing formula on the fretboard.
 * Uses the same approach as Linear mode (findChordPositions + filterByFretSpan)
 */
export function findVoicings(rootNote, chordType, voicingName) {
    console.log(`findVoicings called: ${rootNote} ${chordType} [${voicingName}]`);
    const voicing = VOICING_DICTIONARY[voicingName];
    if (!voicing) return [];

    // 1. Get Canonical Notes and Intervals from Tonal
    let tonalType = chordType;
    if (chordType === 'minor') tonalType = 'm';
    if (chordType === 'major') tonalType = 'M';
    if (chordType === 'dim') tonalType = 'dim';

    const chordData = Chord.get(rootNote + tonalType);
    if (chordData.empty) return [];

    // Map degrees (1, 3, 5, 7) to actual Notes
    const degreeToNote = {};
    chordData.intervals.forEach((interval, index) => {
        const degree = parseInt(interval.charAt(0));
        const note = chordData.notes[index];
        degreeToNote[degree] = note;
    });

    // Handle "10" as "3" (compound interval)
    if (degreeToNote[3]) degreeToNote[10] = degreeToNote[3];

    // 2. Construct Target Notes for this Voicing
    const targetNotes = [];
    for (const deg of voicing.degrees) {
        let note = degreeToNote[deg];

        // Substitute 7 with 1 for triads played with 4-voice shapes
        if (!note && deg === 7) {
            note = degreeToNote[1];
        }

        if (!note) {
            return []; // Missing required degree
        }
        targetNotes.push(note);
    }

    console.log(`Target notes for ${voicingName}:`, targetNotes);

    // 3. Get string sets (use voicing-specific or generate based on numVoices)
    const stringSets = voicing.stringSets || getStringSetsForVoices(voicing.numVoices);

    // 4. Find positions using existing proven function
    const allPositions = [];
    const isDiminished = chordType.includes('dim');
    const maxSpan = isDiminished ? 5 : 2;

    stringSets.forEach(stringSet => {
        const positions = findChordPositions(
            targetNotes,
            stringSet,
            FRETBOARD_DATA,
            { minFret: 0, maxFret: 17 }
        );

        // Filter by fret span
        let playablePositions = filterByFretSpan(positions, maxSpan, isDiminished);

        // Filter to enforce note ordering matches voicing structure
        // targetNotes[0] should be bass (on highest string index number = lowest pitch)
        playablePositions = playablePositions.filter(positionArray => {
            // Sort by string index descending (highest index = Bass E = lowest pitch)
            const sorted = [...positionArray].sort((a, b) => b.string - a.string);

            // Check each note matches expected order
            for (let i = 0; i < sorted.length; i++) {
                if (!areEnharmonic(sorted[i].note, targetNotes[i])) {
                    return false;
                }
            }
            return true;
        });

        allPositions.push(...playablePositions);
    });

    console.log(`Found ${allPositions.length} positions for ${voicingName}`);

    // 5. Format results
    const results = allPositions.map(positionArray => {
        const avgFret = positionArray.reduce((sum, p) => sum + p.fret, 0) / positionArray.length;
        return {
            name: `${rootNote} ${chordType} - ${voicingName}`,
            positions: positionArray,
            avgFret: avgFret,
            notes: targetNotes
        };
    });

    return results.sort((a, b) => a.avgFret - b.avgFret);
}
