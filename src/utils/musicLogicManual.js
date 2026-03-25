export const CHROMATIC_SCALE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const INTERVAL_NAMES = ['R', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];

// Interval qualities based on semitones
const INTERVAL_QUALITY = {
    0: 'P1',   // Perfect unison
    1: 'm2',   // Minor 2nd
    2: 'M2',   // Major 2nd
    3: 'm3',   // Minor 3rd
    4: 'M3',   // Major 3rd
    5: 'P4',   // Perfect 4th
    6: 'TT',   // Tritone
    7: 'P5',   // Perfect 5th
    8: 'm6',   // Minor 6th (aug 5th)
    9: 'M6',   // Major 6th
    10: 'm7',  // Minor 7th
    11: 'M7'   // Major 7th
};

const INTERVAL_TO_SEMITONES = {
    'R': 0, '1': 0,
    'b2': 1, '#1': 1, 'b9': 1,
    '2': 2, '9': 2,
    'b3': 3, '#2': 3,
    '3': 4,
    '4': 5, '11': 5,
    '#4': 6, 'b5': 6, '#11': 6,
    '5': 7,
    '#5': 8, 'b6': 8,
    '6': 9, '13': 9, 'bb7': 9,
    '#6': 10, 'b7': 10,
    '7': 11, 'maj7': 11
};

/**
 * Normalizes a note name to uppercase and handles common sharps/flats
 */
export const normalizeNote = (note) => {
    if (!note) return '';
    let normalized = note.trim().toUpperCase();
    // Simple mapping for common enharmonics if needed, though fretboard data seems standard
    const flatMap = { 'DB': 'C#', 'EB': 'D#', 'GB': 'F#', 'AB': 'G#', 'BB': 'A#' };
    return flatMap[normalized] || normalized;
};

/**
 * Calculates the interval name from root to target
 */
export const getIntervalName = (rootNote, targetNote) => {
    const rootIndex = CHROMATIC_SCALE.indexOf(normalizeNote(rootNote));
    const targetIndex = CHROMATIC_SCALE.indexOf(normalizeNote(targetNote));

    if (rootIndex === -1 || targetIndex === -1) return '';

    // Calculate semitones (0-11)
    const semitones = (targetIndex - rootIndex + 12) % 12;
    return INTERVAL_NAMES[semitones];
};

/**
 * Generates a 2D array of intervals relative to a root note
 */
export const generateIntervalMap = (rootNote, fretboardNotes) => {
    if (!rootNote) return null;

    return fretboardNotes.map(string =>
        string.map(note => getIntervalName(rootNote, note))
    );
};

/**
 * Detects a chord name, inversion, omissions and extensions from a set of selected notes
 */
export const detectChord = (selectedNotes, chordTypes) => {
    if (!selectedNotes || selectedNotes.length === 0) return null;

    // 1. Sort by pitch to find the actual bass note (lowest string/fret)
    const sortedByBass = [...selectedNotes].sort((a, b) => {
        if (a.stringRowIndex !== b.stringRowIndex) return b.stringRowIndex - a.stringRowIndex;
        return a.fretIndex - b.fretIndex;
    });

    const bassNote = sortedByBass[0];
    const uniqueNoteNames = Array.from(new Set(selectedNotes.map(n => normalizeNote(n.note))));

    let matches = [];

    // 2. Try every unique note as the potential musical root
    for (const potentialRootName of uniqueNoteNames) {
        const currentIntervals = uniqueNoteNames.map(noteName => getIntervalName(potentialRootName, noteName));

        for (const chord of chordTypes) {
            const intersection = chord.intervals.filter(val => currentIntervals.includes(val));
            const omitted = chord.intervals.filter(val => !currentIntervals.includes(val));
            const added = currentIntervals.filter(val => !chord.intervals.includes(val));

            // Matching criteria: 
            // - If chord has >= 3 notes, we need at least 3 in intersection
            // - If chord has < 3 notes (Power Chord), we need all in intersection
            const minNotes = Math.min(chord.intervals.length, 3);
            if (intersection.length >= minNotes) {
                // Determine inversion
                const bassInterval = getIntervalName(potentialRootName, bassNote.note);
                let inversion = "Root Position";
                if (['3', 'b3'].includes(bassInterval)) inversion = "1st Inversion";
                else if (['5', 'b5', '#5'].includes(bassInterval)) inversion = "2nd Inversion";
                else if (['7', 'b7'].includes(bassInterval)) inversion = "3rd Inversion";

                // Score the match (higher is better)
                // Priority: Exact > Added > Omitted
                let score = intersection.length * 10 - omitted.length * 5 - added.length * 2;
                if (omitted.length === 0 && added.length === 0) score += 20; // Bonus for exact match

                matches.push({
                    score,
                    root: potentialRootName,
                    bass: bassNote.note,
                    chord,
                    omitted,
                    added,
                    inversion
                });
            }
        }
    }

    if (matches.length === 0) return null;

    // 3. Pick the best match
    const best = matches.sort((a, b) => b.score - a.score)[0];
    const { root, bass, chord, omitted, added, inversion } = best;

    // 4. Format labels
    let annotations = [];
    if (omitted.length > 0) {
        annotations.push(`omitted ${omitted.join(', ')}`);
    }
    if (added.length > 0) {
        annotations.push(`add ${added.join(', ')}`);
    }

    const annotationStr = annotations.length > 0 ? `(${annotations.join(', ')})` : "";
    const isSlashChord = inversion !== "Root Position";

    // Combine base intervals with added ones, minus omitted ones for voicing generation
    const allIntervals = [...chord.intervals.filter(i => !omitted.includes(i)), ...added];

    return {
        root,
        bass,
        name: chord.name,
        fullName: `${root}${chord.abbreviation}${isSlashChord ? `/${bass}` : ""}`,
        details: `${chord.name}${isSlashChord ? ` (${inversion})` : ""} ${annotationStr}`.trim(),
        intervalsUsed: allIntervals,
        rootName: root,
        chordType: chord // Pass the full chord object for voicing access
    };
};

/**
 * Finds all positions on the fretboard for a given set of note names
 */
export const findNotePositions = (noteNames, fretboardNotes) => {
    const positions = {};
    noteNames.forEach(name => {
        positions[name] = [];
        fretboardNotes.forEach((string, stringIndex) => {
            string.forEach((note, fretIndex) => {
                if (normalizeNote(note) === normalizeNote(name)) {
                    positions[name].push({ stringIndex, fretIndex, note });
                }
            });
        });
    });
    return positions;
};

/**
 * Generates a unique key for a voicing to detect duplicates
 */
const getVoicingKey = (voicing) => {
    return voicing
        .map(p => `${p.stringIndex}-${p.fretIndex}`)
        .sort()
        .join('|');
};

/**
 * Given a root note and an interval, returns the actual note name
 */
const intervalToNote = (rootNote, interval) => {
    const root = normalizeNote(rootNote);
    const rootIndex = CHROMATIC_SCALE.indexOf(root);
    if (rootIndex === -1) return null;
    
    const semitones = INTERVAL_TO_SEMITONES[interval];
    if (semitones === undefined) return null;
    
    const noteIndex = (rootIndex + semitones) % 12;
    return CHROMATIC_SCALE[noteIndex];
};

/**
 * Given a root note and a target note, returns the interval
 */
const noteToInterval = (rootNote, targetNote) => {
    return getIntervalName(rootNote, targetNote);
};

/**
 * On a given string, find the fret for a specific note (nearest to reference fret)
 */
const findNoteOnString = (noteName, stringIndex, fretboardNotes, referenceFret = 0, maxFret = 17) => {
    const stringNotes = fretboardNotes[stringIndex];
    if (!stringNotes) return null;
    
    const targetNote = normalizeNote(noteName);
    let bestFret = null;
    let bestDistance = Infinity;
    
    for (let fret = 0; fret <= maxFret && fret < stringNotes.length; fret++) {
        if (normalizeNote(stringNotes[fret]) === targetNote) {
            const distance = Math.abs(fret - referenceFret);
            if (distance < bestDistance) {
                bestDistance = distance;
                bestFret = fret;
            }
        }
    }
    
    return bestFret;
};

/**
 * Generates all rotations (inversions) of a voicing by cycling through intervals
 * 
 * Process:
 * 1. Parse the base voicing (defined relative to C root)
 * 2. Determine what interval each string plays in the base voicing
 * 3. For each rotation, advance each string's interval to the next one in the chord
 * 4. Find the new fret positions for the target root
 */
const generateVoicingRotations = (baseVoicing, rootNote, chordIntervals, fretboardNotes) => {
    const rotations = [];
    const numIntervals = chordIntervals.length;
    
    // Parse the base voicing (relative to C)
    const parts = baseVoicing.trim().split(/\s+/).slice(0, 6);
    if (parts.length < 6) return rotations;
    
    // String index mapping: parts[0] = Low E (stringIndex 5), parts[5] = High E (stringIndex 0)
    // First, figure out what INTERVAL each string plays in the base C voicing
    const playedStrings = [];
    
    for (let s = 0; s < 6; s++) {
        const p = parts[s].toLowerCase();
        if (p !== 'x') {
            const baseFret = parseInt(p);
            if (!isNaN(baseFret)) {
                const stringIndex = 5 - s; // Convert to our string indexing
                
                // Get the note at this fret on this string (base C voicing)
                const stringNotes = fretboardNotes[stringIndex];
                if (stringNotes && baseFret < stringNotes.length) {
                    const noteAtFret = normalizeNote(stringNotes[baseFret]);
                    // Get interval relative to C (since voicings are C-based)
                    const intervalInBase = getIntervalName('C', noteAtFret);
                    
                    // Find where this interval is in the chord's interval array
                    const intervalIdx = chordIntervals.indexOf(intervalInBase);
                    
                    playedStrings.push({
                        partIndex: s,
                        stringIndex,
                        baseFret,
                        baseInterval: intervalInBase,
                        intervalIdx: intervalIdx >= 0 ? intervalIdx : 0
                    });
                }
            }
        }
    }
    
    if (playedStrings.length === 0) return rotations;
    
    // Helper function to try generating a voicing at a given reference fret
    const tryGenerateVoicing = (baseReferenceFret, rotation) => {
        const voicingNotes = [];
        const fretPositions = [];
        
        for (let i = 0; i < playedStrings.length; i++) {
            const { stringIndex, baseFret, intervalIdx } = playedStrings[i];
            const newIntervalIdx = (intervalIdx + rotation) % numIntervals;
            const targetInterval = chordIntervals[newIntervalIdx];
            const targetNote = intervalToNote(rootNote, targetInterval);
            
            if (!targetNote) return null;
            
            const searchRef = fretPositions.length > 0 
                ? fretPositions.reduce((a, b) => a + b, 0) / fretPositions.length 
                : baseReferenceFret;
            
            const fret = findNoteOnString(targetNote, stringIndex, fretboardNotes, searchRef);
            
            if (fret === null) return null;
            
            fretPositions.push(fret);
            voicingNotes.push({
                stringIndex,
                fretIndex: fret,
                note: targetNote,
                interval: targetInterval
            });
        }
        
        // Check all intervals present
        const intervalsInVoicing = new Set(voicingNotes.map(n => n.interval));
        const allIntervalsPresent = chordIntervals.every(interval => intervalsInVoicing.has(interval));
        if (voicingNotes.length !== numIntervals || !allIntervalsPresent) return null;
        
        // Calculate span
        const frets = voicingNotes.map(n => n.fretIndex).filter(f => f > 0);
        const span = frets.length > 0 ? Math.max(...frets) - Math.min(...frets) : 0;
        
        return { voicingNotes, span };
    };
    
    // For each rotation (0 = original transposed, 1 = first inversion, etc.)
    for (let rotation = 0; rotation < numIntervals; rotation++) {
        let referenceFret = playedStrings[0].baseFret;
        
        // Try at the base reference
        let result = tryGenerateVoicing(referenceFret, rotation);
        
        // If span is too wide, try again with reference +12 frets
        if (result && result.span > 5) {
            const altResult = tryGenerateVoicing(referenceFret + 12, rotation);
            if (altResult && altResult.span <= result.span) {
                result = altResult;
            }
        }
        
        // If first attempt failed, also try +12
        if (!result) {
            result = tryGenerateVoicing(referenceFret + 12, rotation);
        }
        
        if (result && result.voicingNotes.length > 0) {
            const voicingNotes = result.voicingNotes;
            // Determine the inversion name based on bass note (lowest string = highest stringIndex)
            const bassNote = voicingNotes.reduce((lowest, n) => 
                n.stringIndex > lowest.stringIndex ? n : lowest
            , voicingNotes[0]);
            
            let inversionName = "Root Position";
            if (bassNote.interval === '3' || bassNote.interval === 'b3') {
                inversionName = "1st Inversion";
            } else if (bassNote.interval === '5' || bassNote.interval === 'b5' || bassNote.interval === '#5') {
                inversionName = "2nd Inversion";
            } else if (bassNote.interval === '7' || bassNote.interval === 'b7') {
                inversionName = "3rd Inversion";
            } else if (bassNote.interval !== 'R') {
                inversionName = `${bassNote.interval} in Bass`;
            }
            
            // Build the voicing string for display
            const voicingStr = parts.map((p, idx) => {
                if (p.toLowerCase() === 'x') return 'x';
                const played = playedStrings.find(ps => ps.partIndex === idx);
                if (played) {
                    const note = voicingNotes.find(vn => vn.stringIndex === played.stringIndex);
                    return note ? note.fretIndex.toString() : 'x';
                }
                return 'x';
            }).join(' ');
            
            rotations.push({
                notes: voicingNotes,
                type: inversionName,
                stringset: voicingStr,
                rotation
            });
        }
    }
    
    return rotations;
};

/**
 * Converts intervals to actual note names given a root
 */
export const intervalsToNotes = (rootNote, intervals) => {
    const root = normalizeNote(rootNote);
    const rootIndex = CHROMATIC_SCALE.indexOf(root);
    if (rootIndex === -1) return [];
    
    const notes = [];
    intervals.forEach(interval => {
        const semitones = INTERVAL_TO_SEMITONES[interval];
        if (semitones !== undefined) {
            const noteIndex = (rootIndex + semitones) % 12;
            const noteName = CHROMATIC_SCALE[noteIndex];
            if (!notes.includes(noteName)) {
                notes.push(noteName);
            }
        }
    });
    
    return notes;
};

/**
 * ===========================================
 * TERTIARY HARMONY / SCALE CYCLING FUNCTIONS
 * ===========================================
 */

/**
 * Gets the semitone distance between two notes
 */
export const getSemitones = (note1, note2) => {
    const idx1 = CHROMATIC_SCALE.indexOf(normalizeNote(note1));
    const idx2 = CHROMATIC_SCALE.indexOf(normalizeNote(note2));
    if (idx1 === -1 || idx2 === -1) return null;
    return (idx2 - idx1 + 12) % 12;
};

/**
 * Builds a chord by stacking thirds through a scale
 * 
 * @param {string[]} scaleNotes - Array of note names in the scale
 * @param {number} rootIndex - Index of the root note in the scale (0-based)
 * @param {number} numNotes - How many notes in the chord (3=triad, 4=7th, 5=9th, etc.)
 * @returns {object} - Chord info with notes, intervals, and quality
 */
export const buildTertiaryChord = (scaleNotes, rootIndex, extensionLevel) => {
    const n = scaleNotes.length;
    
    // Build full tertiary stack first (for quality detection)
    const fullStack = [];
    for (let i = 0; i < 7; i++) {
        const scaleIndex = (rootIndex + i * 2) % n;
        fullStack.push(scaleNotes[scaleIndex]);
    }
    
    // Calculate all intervals from root for quality detection
    const root = fullStack[0];
    const fullIntervals = fullStack.map(note => getSemitones(root, note));
    
    // Determine chord quality based on full interval pattern
    const quality = determineChordQuality(fullIntervals);
    
    // Now select only the notes we need for the voicing
    // Shell voicing: keep root, 3rd, 5th, and the target extension
    // This keeps chords to 3-4 notes for playability
    let chordNotes = [];
    let intervals = [];
    
    if (extensionLevel === 3) {
        // Triad: 1, 3, 5
        chordNotes = [fullStack[0], fullStack[1], fullStack[2]];
        intervals = [fullIntervals[0], fullIntervals[1], fullIntervals[2]];
    } else if (extensionLevel === 4) {
        // 7th: 1, 3, 5, 7
        chordNotes = [fullStack[0], fullStack[1], fullStack[2], fullStack[3]];
        intervals = [fullIntervals[0], fullIntervals[1], fullIntervals[2], fullIntervals[3]];
    } else if (extensionLevel === 5) {
        // 9th: 1, 3, 5, 9 (omit 7th for playability)
        chordNotes = [fullStack[0], fullStack[1], fullStack[2], fullStack[4]];
        intervals = [fullIntervals[0], fullIntervals[1], fullIntervals[2], fullIntervals[4]];
    } else if (extensionLevel === 6) {
        // 11th: 1, 3, 5, 11 (omit 7th, 9th for playability)
        chordNotes = [fullStack[0], fullStack[1], fullStack[2], fullStack[5]];
        intervals = [fullIntervals[0], fullIntervals[1], fullIntervals[2], fullIntervals[5]];
    } else if (extensionLevel === 7) {
        // 13th: 1, 3, 5, 13 (omit 7th, 9th, 11th for playability)
        chordNotes = [fullStack[0], fullStack[1], fullStack[2], fullStack[6]];
        intervals = [fullIntervals[0], fullIntervals[1], fullIntervals[2], fullIntervals[6]];
    }
    
    return {
        root,
        notes: chordNotes,
        intervals,
        quality,
        scaleDegree: rootIndex + 1
    };
};

/**
 * Determines chord quality from interval pattern (in semitones)
 */
const determineChordQuality = (intervals) => {
    // intervals[0] is always 0 (root)
    // intervals[1] is the 3rd
    // intervals[2] is the 5th
    // intervals[3] is the 7th (if present)
    // etc.
    
    const third = intervals[1];
    const fifth = intervals[2];
    const seventh = intervals[3];
    const ninth = intervals[4];
    const eleventh = intervals[5];
    const thirteenth = intervals[6];
    
    let quality = '';
    let symbol = '';
    
    // Basic triad quality
    if (third === 4 && fifth === 7) {
        quality = 'Major';
        symbol = '';
    } else if (third === 3 && fifth === 7) {
        quality = 'Minor';
        symbol = 'm';
    } else if (third === 3 && fifth === 6) {
        quality = 'Diminished';
        symbol = 'dim';
    } else if (third === 4 && fifth === 8) {
        quality = 'Augmented';
        symbol = 'aug';
    } else if (third === 5 && fifth === 7) {
        quality = 'Sus4';
        symbol = 'sus4';
    } else if (third === 2 && fifth === 7) {
        quality = 'Sus2';
        symbol = 'sus2';
    } else {
        quality = 'Unknown';
        symbol = '?';
    }
    
    // Add 7th quality
    if (seventh !== undefined) {
        if (seventh === 11) {
            // Major 7th
            if (quality === 'Major') {
                quality = 'Major 7';
                symbol = 'maj7';
            } else if (quality === 'Minor') {
                quality = 'Minor/Major 7';
                symbol = 'm(maj7)';
            } else if (quality === 'Augmented') {
                quality = 'Augmented Major 7';
                symbol = 'aug(maj7)';
            }
        } else if (seventh === 10) {
            // Minor 7th (dominant)
            if (quality === 'Major') {
                quality = 'Dominant 7';
                symbol = '7';
            } else if (quality === 'Minor') {
                quality = 'Minor 7';
                symbol = 'm7';
            } else if (quality === 'Diminished') {
                quality = 'Half-Diminished';
                symbol = 'ø7';
            } else if (quality === 'Augmented') {
                quality = 'Augmented 7';
                symbol = 'aug7';
            }
        } else if (seventh === 9) {
            // Diminished 7th
            if (quality === 'Diminished') {
                quality = 'Diminished 7';
                symbol = 'dim7';
            }
        }
    }
    
    // Add 9th, 11th, 13th extensions
    let extensions = '';
    if (ninth !== undefined) {
        if (ninth === 2) extensions += '9 ';
        else if (ninth === 1) extensions += 'b9 ';
        else if (ninth === 3) extensions += '#9 ';
    }
    if (eleventh !== undefined) {
        if (eleventh === 5) extensions += '11 ';
        else if (eleventh === 6) extensions += '#11 ';
        else if (eleventh === 4) extensions += 'b11 ';
    }
    if (thirteenth !== undefined) {
        if (thirteenth === 9) extensions += '13 ';
        else if (thirteenth === 8) extensions += 'b13 ';
        else if (thirteenth === 10) extensions += '#13 ';
    }
    
    return {
        name: quality + (extensions ? ' (' + extensions.trim() + ')' : ''),
        symbol: symbol,
        extensions: extensions.trim()
    };
};

/**
 * Generates all diatonic chords from a scale using tertiary harmony
 * 
 * @param {string[]} scaleNotes - Array of note names in the scale
 * @param {number} numNotes - How many notes per chord (3=triads, 4=7ths, etc.)
 * @returns {object[]} - Array of chord objects
 */
export const generateScaleChords = (scaleNotes, numNotes = 3) => {
    if (!scaleNotes || scaleNotes.length < 3) return [];
    
    const chords = [];
    
    for (let i = 0; i < scaleNotes.length; i++) {
        const chord = buildTertiaryChord(scaleNotes, i, numNotes);
        chords.push(chord);
    }
    
    return chords;
};

/**
 * Finds all positions of scale notes on the fretboard
 */
export const findScalePositions = (scaleNotes, fretboardNotes) => {
    const positions = [];
    const normalizedScale = scaleNotes.map(n => normalizeNote(n));
    
    fretboardNotes.forEach((string, stringIndex) => {
        string.forEach((note, fretIndex) => {
            if (normalizedScale.includes(normalizeNote(note))) {
                positions.push({
                    stringIndex,
                    fretIndex,
                    note: normalizeNote(note),
                    isRoot: normalizeNote(note) === normalizedScale[0]
                });
            }
        });
    });
    
    return positions;
};

/**
 * Finds all positions of chord notes on the fretboard
 */
export const findChordPositions = (chordNotes, fretboardNotes) => {
    const positions = [];
    const normalizedChord = chordNotes.map(n => normalizeNote(n));
    
    fretboardNotes.forEach((string, stringIndex) => {
        string.forEach((note, fretIndex) => {
            const normalizedNote = normalizeNote(note);
            if (normalizedChord.includes(normalizedNote)) {
                positions.push({
                    stringIndex,
                    fretIndex,
                    note: normalizedNote,
                    isRoot: normalizedNote === normalizedChord[0]
                });
            }
        });
    });
    
    return positions;
};

/**
 * Roman numeral representation of scale degrees
 */
export const getRomanNumeral = (degree, quality) => {
    const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
    const numeral = numerals[(degree - 1) % numerals.length] || degree.toString();
    
    // Lowercase for minor/diminished
    if (quality.name.includes('Minor') || quality.name.includes('Diminished') || quality.name.includes('Half-Diminished')) {
        return numeral.toLowerCase() + (quality.name.includes('Diminished') || quality.name.includes('Half-Diminished') ? '°' : '');
    }
    
    // Add + for augmented
    if (quality.name.includes('Augmented')) {
        return numeral + '+';
    }
    
    return numeral;
};

export const generateAllVoicings = (rootNote, intervals, fretboardNotes, chordType, userInput = []) => {
    if (!rootNote) return [];

    const targetRoot = normalizeNote(rootNote);
    const targetRootIndex = CHROMATIC_SCALE.indexOf(targetRoot);
    if (targetRootIndex === -1) return [];

    const finalSuggestions = [];
    const seenKeys = new Set();
    
    // Helper to create a unique key for deduplication
    const getKey = (notes) => notes
        .map(p => `${p.stringIndex}-${p.fretIndex}`)
        .sort()
        .join('|');
    
    // Get the string set the user is currently playing (for prioritization)
    // Note: user input uses stringRowIndex, voicings use stringIndex (same values, different property names)
    const userStringSet = userInput.map(n => n.stringRowIndex).sort().join('-');

    // Check if we have voicings defined for this chord type
    if (!chordType?.voicings?.length || !chordType?.intervals?.length) {
        return finalSuggestions;
    }

    const chordIntervals = chordType.intervals; // e.g., ["R", "3", "5", "7"]
    
    // Collect all voicings with their string set info
    const allVoicings = [];
    
    // For each predefined voicing shape
    chordType.voicings.forEach(voicingStr => {
        // Generate all rotations (inversions) of this voicing
        const rotations = generateVoicingRotations(
            voicingStr,
            targetRoot,
            chordIntervals,
            fretboardNotes
        );
        
        rotations.forEach(rotation => {
            const key = getKey(rotation.notes);
            if (!seenKeys.has(key)) {
                seenKeys.add(key);
                const voicingStringSet = rotation.notes.map(n => n.stringIndex).sort().join('-');
                allVoicings.push({
                    notes: rotation.notes,
                    type: rotation.type,
                    stringset: rotation.stringset,
                    matchesUserStringSet: voicingStringSet === userStringSet
                });
            }
        });
    });
    
    // Helper: get bass note (highest stringIndex = lowest pitch)
    const getBassNote = (v) => v.notes.reduce((low, n) => n.stringIndex > low.stringIndex ? n : low, v.notes[0]);
    
    // Helper: get string set key (sorted string indices)
    const getStringSetKey = (v) => v.notes.map(n => n.stringIndex).sort((a,b) => b-a).join('-');
    
    // Group by string set
    const groups = {};
    allVoicings.forEach(v => {
        const key = getStringSetKey(v);
        if (!groups[key]) groups[key] = [];
        groups[key].push(v);
    });
    
    // Sort each group by bass fret position (ascending - low frets first)
    Object.values(groups).forEach(group => {
        group.sort((a, b) => getBassNote(a).fretIndex - getBassNote(b).fretIndex);
    });
    
    // Order string sets: user's first, then by bass string (6th → 5th → 4th...)
    const keys = Object.keys(groups).sort((a, b) => {
        const aMax = parseInt(a.split('-')[0]); // First element is highest (bass string)
        const bMax = parseInt(b.split('-')[0]);
        return bMax - aMax; // Higher string index first (6th string before 5th)
    });
    
    // Build result: user's string set first
    const result = [];
    keys.forEach(key => {
        if (groups[key][0]?.matchesUserStringSet) {
            result.push(...groups[key]);
        }
    });
    keys.forEach(key => {
        if (!groups[key][0]?.matchesUserStringSet) {
            result.push(...groups[key]);
        }
    });
    
    return result;
};

