// Chord definitions: semitones from root
// Format: [interval1, interval2, interval3, ...]

export const CHORD_TYPES = {
  // Triads (3 notes)
  'major': [0, 4, 7],           // 1, 3, 5
  'minor': [0, 3, 7],           // 1, b3, 5
  'dim': [0, 3, 6],             // 1, b3, b5
  'aug': [0, 4, 8],             // 1, 3, #5
  
  // Seventh chords (4 notes)
  'maj7': [0, 4, 7, 11],        // 1, 3, 5, 7
  'min7': [0, 3, 7, 10],        // 1, b3, 5, b7
  '7': [0, 4, 7, 10],           // 1, 3, 5, b7 (dominant 7)
  'min7b5': [0, 3, 6, 10],      // 1, b3, b5, b7 (half-diminished)
  'dim7': [0, 3, 6, 9],         // 1, b3, b5, bb7 (diminished 7)
  'minMaj7': [0, 3, 7, 11],     // 1, b3, 5, 7
  'aug7': [0, 4, 8, 10],        // 1, 3, #5, b7
  'augMaj7': [0, 4, 8, 11],     // 1, 3, #5, 7
  
  // Sixth chords (4 notes)
  '6': [0, 4, 7, 9],            // 1, 3, 5, 6
  'min6': [0, 3, 7, 9],         // 1, b3, 5, 6
  
  // Suspended chords (3 notes)
  'sus2': [0, 2, 7],            // 1, 2, 5
  'sus4': [0, 5, 7],            // 1, 4, 5
  '7sus4': [0, 5, 7, 10],       // 1, 4, 5, b7 (4 notes)
  
  // Ninth chords (5 notes)
  'maj9': [0, 4, 7, 11, 14],    // 1, 3, 5, 7, 9
  'min9': [0, 3, 7, 10, 14],    // 1, b3, 5, b7, 9
  '9': [0, 4, 7, 10, 14],       // 1, 3, 5, b7, 9 (dominant 9)
  'add9': [0, 4, 7, 14],        // 1, 3, 5, 9 (4 notes, no 7th)
  'minAdd9': [0, 3, 7, 14],     // 1, b3, 5, 9 (4 notes)
  
  // Eleventh chords (5 notes - omit 9th)
  '11': [0, 4, 7, 10, 17],      // 1, 3, 5, b7, 11
  'min11': [0, 3, 7, 10, 17],   // 1, b3, 5, b7, 11

  // Thirteenth chords (5 notes - omit 9th and 11th)
  '13': [0, 4, 7, 10, 21],      // 1, 3, 5, b7, 13
  'min13': [0, 3, 7, 10, 21],   // 1, b3, 5, b7, 13
};

// Chord notation aliases - map common variations to standard types
export const CHORD_ALIASES = {
  // Major variations
  'M': 'major',
  'maj': 'major',
  '': 'major',  // Just root note = major triad
  
  // Minor variations
  'm': 'minor',
  'min': 'minor',
  '-': 'minor',
  
  // Diminished variations
  'diminished': 'dim',
  'o': 'dim',
  '°': 'dim',
  
  // Augmented variations
  'augmented': 'aug',
  '+': 'aug',
  
  // Major 7th variations
  'M7': 'maj7',
  'Maj7': 'maj7',
  'ma7': 'maj7',
  'Δ7': 'maj7',
  'maj7': 'maj7',
  
  // Minor 7th variations
  'm7': 'min7',
  'min7': 'min7',
  '-7': 'min7',
  
  // Dominant 7th variations
  'dom7': '7',
  
  // Half-diminished variations
  'ø7': 'min7b5',
  'ø': 'min7b5',
  'm7b5': 'min7b5',
  
  // Diminished 7th variations
  'o7': 'dim7',
  '°7': 'dim7',
  'º7': 'dim7',
  '°': 'dim7',
  'º': 'dim7',
  'dim7': 'dim7',
  
  // Minor major 7th variations
  'mM7': 'minMaj7',
  'minMaj7': 'minMaj7',
  'm(maj7)': 'minMaj7',
  
  // Augmented 7th variations
  '+7': 'aug7',
  'aug7': 'aug7',
  
  // Augmented major 7th variations
  '+M7': 'augMaj7',
  '+maj7': 'augMaj7',
  
  // Sixth chord variations
  'maj6': '6',
  'M6': '6',
  'm6': 'min6',
  
  // Suspended variations
  'sus2': 'sus2',
  'sus4': 'sus4',
  'sus': 'sus4',  // Default sus = sus4
  
  // Ninth variations
  'M9': 'maj9',
  'Maj9': 'maj9',
  'm9': 'min9',
  'min9': 'min9',
  'dom9': '9',
  
  // Add9 variations
  'add9': 'add9',
  'madd9': 'minAdd9',
  
  // Eleventh variations
  'dom11': '11',
  
  // Thirteenth variations
  'dom13': '13',
};

// Get voice count for a chord type
export function getChordVoiceCount(chordType) {
  const intervals = CHORD_TYPES[chordType];
  if (!intervals) return 0;
  return intervals.length;
}

// Get max fret span for a chord based on voice count
export function getMaxFretSpan(voiceCount) {
  if (voiceCount <= 3) return 4;  // Triads: 4 frets
  if (voiceCount === 4) return 5;  // 7th chords: 5 frets
  if (voiceCount === 5) return 6;  // 9th chords: 6 frets
  return 7;  // Extended chords: 7 frets
}

