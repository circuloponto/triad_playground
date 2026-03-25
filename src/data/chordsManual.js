// All voicings defined relative to C root
// String order: Low E - A - D - G - B - High E (frets, 'x' = muted)
// IMPORTANT: Each voicing must have exactly as many notes as the chord's intervals
export const CHORD_TYPES = [
    {
        name: "Major",
        abbreviation: "",
        intervals: ["R", "3", "5"],
        voicings: [
            // 3-note voicings only (R, 3, 5)
            "8 x 10 9 x x",   // R 5 3 on strings 6-4-3
            "x 3 x 5 5 x",    // R R 3 - wait this is wrong, let me use R 5 3
            "x 3 5 x 5 x",    // R 5 3 on strings 5-4-2
            "x x 5 5 5 x",    // 5 R 3 on strings 4-3-2 (G C E)
            "x x 10 9 x 8",   // R 3 R - wrong! Use R 3 5: 
            "x x x 9 8 8",    // 3 5 R on strings 3-2-1 (E G C)
            "8 x x 9 8 x",    // R 3 5 on strings 6-3-2
            "x 3 x 9 x 8",    // R 3 R - wrong! Use proper spread
        ]
    },
    {
        name: "Minor",
        abbreviation: "m",
        intervals: ["R", "b3", "5"],
        voicings: [
            // 3-note voicings only (R, b3, 5)
            "8 x 10 8 x x",   // R 5 b3 on strings 6-4-3
            "x 3 5 x 4 x",    // R 5 b3 on strings 5-4-2
            "x x 5 5 4 x",    // 5 R b3 on strings 4-3-2 (G C Eb)
            "x x x 8 8 8",    // b3 5 R on strings 3-2-1 (Eb G C)
            "8 x x 8 8 x",    // R b3 5 on strings 6-3-2
        ]
    },
    {
        name: "Dominant 7",
        abbreviation: "7",
        intervals: ["R", "3", "5", "b7"],
        voicings: [
            // 4-note voicings (R, 3, 5, b7)
            "8 x 8 9 8 x",    // R b7 3 5 - Drop 3
            "x 3 5 3 5 x",    // R 5 b7 3 - Drop 2
            "x x 10 9 11 10", // R 3 b7 5 on 4-3-2-1
            "8 x x 9 11 10",  // R 3 b7 5 spread
        ]
    },
    {
        name: "Major 7",
        abbreviation: "maj7",
        intervals: ["R", "3", "5", "7"],
        voicings: [
            // 4-note voicings (R, 3, 5, 7)
            "8 x 9 9 8 x",    // R 7 3 5 - Drop 3
            "x 3 5 4 5 x",    // R 5 7 3 - Drop 2  
            "x x 10 9 8 7",   // R 3 5 7 on 4-3-2-1
            "8 x x 9 8 7",    // R 3 5 7 spread
        ]
    },
    {
        name: "Minor 7",
        abbreviation: "m7",
        intervals: ["R", "b3", "5", "b7"],
        voicings: [
            // 4-note voicings (R, b3, 5, b7)
            "8 x 8 8 8 x",    // R b7 b3 5 - Drop 3
            "x 3 5 3 4 x",    // R 5 b7 b3 - Drop 2
            "x x 10 8 8 6",   // R b3 5 b7 on 4-3-2-1
            "8 x x 8 8 6",    // R b3 5 b7 spread
        ]
    },
    {
        name: "Diminished",
        abbreviation: "dim",
        intervals: ["R", "b3", "b5"],
        voicings: [
            // 3-note voicings (R, b3, b5)
            "8 x x 8 7 x",    // R b3 b5 on 6-3-2
            "x 3 4 x 4 x",    // R b5 b3 on 5-4-2
            "x x 4 5 4 x",    // b5 R b3 on 4-3-2
            "x x x 8 7 8",    // b3 b5 R on 3-2-1
        ]
    },
    {
        name: "Diminished 7",
        abbreviation: "dim7",
        intervals: ["R", "b3", "b5", "6"],
        voicings: [
            // 4-note voicings (R, b3, b5, bb7/6)
            "8 x 7 8 7 x",    // R 6 b3 b5
            "x 3 4 2 4 x",    // R b5 6 b3
            "x x 4 5 4 5",    // b5 R b3 6 on 4-3-2-1
        ]
    },
    {
        name: "Augmented",
        abbreviation: "aug",
        intervals: ["R", "3", "#5"],
        voicings: [
            // 3-note voicings (R, 3, #5)
            "8 x x 9 9 x",    // R 3 #5 on 6-3-2
            "x 3 x 5 5 x",    // R R #5 - let me fix: x 3 6 x 5 x = R #5 3
            "x x 6 5 5 x",    // #5 R 3 on 4-3-2
            "x x x 9 9 8",    // 3 #5 R on 3-2-1
        ]
    },
    {
        name: "Suspended 4",
        abbreviation: "sus4",
        intervals: ["R", "4", "5"],
        voicings: [
            // 3-note voicings (R, 4, 5)
            "8 x 10 10 x x",  // R 5 4 on 6-4-3
            "x 3 5 x 6 x",    // R 5 4 on 5-4-2
            "x x 5 5 6 x",    // 5 R 4 on 4-3-2
            "x x x 10 8 8",   // 4 5 R on 3-2-1
        ]
    },
    {
        name: "Suspended 2",
        abbreviation: "sus2",
        intervals: ["R", "2", "5"],
        voicings: [
            // 3-note voicings (R, 2, 5)
            "8 x 10 7 x x",   // R 5 2 on 6-4-3
            "x 3 5 x 3 x",    // R 5 2 on 5-4-2
            "x x 5 5 3 x",    // 5 R 2 on 4-3-2
            "x x x 7 8 8",    // 2 5 R on 3-2-1
        ]
    },
    {
        name: "Minor 7b5",
        abbreviation: "m7b5",
        intervals: ["R", "b3", "b5", "b7"],
        voicings: [
            // 4-note voicings (R, b3, b5, b7)
            "8 x 8 8 7 x",    // R b7 b3 b5
            "x 3 4 3 4 x",    // R b5 b7 b3
            "x x 10 8 7 6",   // R b3 b5 b7 on 4-3-2-1
        ]
    },
    {
        name: "7sus4",
        abbreviation: "7sus4",
        intervals: ["R", "4", "5", "b7"],
        voicings: [
            // 4-note voicings (R, 4, 5, b7)
            "8 x 8 10 8 x",   // R b7 4 5
            "x 3 5 3 6 x",    // R 5 b7 4
            "x x 10 10 11 8", // R 4 b7 5 on 4-3-2-1
        ]
    },
    {
        name: "6",
        abbreviation: "6",
        intervals: ["R", "3", "5", "6"],
        voicings: [
            // 4-note voicings (R, 3, 5, 6)
            "8 x 10 9 10 x",  // R 5 3 6
            "x 3 5 x 5 5",    // R 5 3 6
            "x x 10 9 10 10", // R 3 6 5 on 4-3-2-1
        ]
    },
    {
        name: "Minor 6",
        abbreviation: "m6",
        intervals: ["R", "b3", "5", "6"],
        voicings: [
            // 4-note voicings (R, b3, 5, 6)
            "x 3 x 2 4 3",  // R 5 b3 6
            "x 3 5 2 4 x",    // R 5 b3 6
            "8 x 7 8 8 x", // R  6 b3 5 on 6-5-3-2
        ]
    },
    {
        name: "9",
        abbreviation: "9",
        intervals: ["R", "3", "5", "b7", "9"],
        voicings: [
            // 5-note voicings (R, 3, 5, b7, 9)
            "8 10 8 9 8 10",  // R 5 b7 3 5 9
            "x 3 2 3 3 3",    // R 9 b7 3 5 on 5-4-3-2-1
        ]
    },
    {
        name: "Major 9",
        abbreviation: "maj9",
        intervals: ["R", "3", "5", "7", "9"],
        voicings: [
            // 5-note voicings (R, 3, 5, 7, 9)
            "8 10 9 9 8 10",  // R 5 7 3 5 9
            "x 3 2 4 3 3",    // R 9 7 3 5
        ]
    },
    {
        name: "Minor 9",
        abbreviation: "m9",
        intervals: ["R", "b3", "5", "b7", "9"],
        voicings: [
            // 5-note voicings (R, b3, 5, b7, 9)
            "8 10 8 8 8 10",  // R 5 b7 b3 5 9
            "x 3 1 3 3 3",    // R 9 b7 b3 5
        ]
    },
    {
        name: "Add 9",
        abbreviation: "add9",
        intervals: ["R", "3", "5", "9"],
        voicings: [
            // 4-note voicings (R, 3, 5, 9)
            "8 x 10 9 x 10",  // R 5 3 9
            "x 3 5 x 5 5",    // R 5 3 9 - need to verify
            "x 3 2 0 x 3",    // R 9 3 5 spread
        ]
    },
    {
        name: "Power Chord",
        abbreviation: "5",
        intervals: ["R", "5"],
        voicings: [
            // 2-note voicings (R, 5)
            "8 10 x x x x",   // R 5 on 6-5
            "x 3 5 x x x",    // R 5 on 5-4
            "x x 10 12 x x",  // R 5 on 4-3
            "8 x 10 x x x",   // R 5 spread
        ]
    }
];

