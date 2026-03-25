// Scale definitions: semitones from root
export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  melodicMinor: [0, 2, 3, 5, 7, 9, 11], // Ascending melodic minor (natural 6th and 7th)
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11], // Harmonic minor (raised 7th)
  harmonicMajor: [0, 2, 4, 5, 7, 8, 11], // Harmonic major (lowered 6th)
  halfWhole: [0, 1, 3, 4, 6, 7, 9, 10], // Diminished scale (half-whole)
  wholeHalf: [0, 2, 3, 5, 6, 8, 9, 11], // Diminished scale (whole-half)
};

// Note names
export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Convert semitone offset to note name
export function semitoneToNote(rootSemitone, semitoneOffset) {
  const noteIndex = (rootSemitone + semitoneOffset) % 12;
  return NOTE_NAMES[noteIndex];
}

// Get root semitone from note name
export function noteToSemitone(note) {
  return NOTE_NAMES.indexOf(note);
}

// Get scale degree note
export function getScaleDegreeNote(root, scaleType, degree) {
  // degree is 1-7
  const rootSemitone = noteToSemitone(root);
  const scale = SCALES[scaleType];
  const semitoneOffset = scale[(degree - 1) % 7];
  return semitoneToNote(rootSemitone, semitoneOffset);
}

// Get all notes in scale
export function getScaleNotes(root, scaleType) {
  const rootSemitone = noteToSemitone(root);
  const scale = SCALES[scaleType];
  return scale.map(offset => semitoneToNote(rootSemitone, offset));
}

