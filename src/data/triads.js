// Triad definitions: semitones from root
export const TRIADS = {
  major: [0, 4, 7],      // 1, 3, 5
  minor: [0, 3, 7],      // 1, b3, 5
  diminished: [0, 3, 6], // 1, b3, b5
  augmented: [0, 4, 8],  // 1, 3, #5
  // Add more as needed
};

import { getScaleDegreeNote, noteToSemitone, semitoneToNote } from './scales';

// Build triad from scale degrees
export function buildTriadFromDegrees(degrees, root, scaleType) {
  // degrees is array like [1, 3, 5] (scale degrees)
  // Returns array of note names
  return degrees.map(degree => getScaleDegreeNote(root, scaleType, degree));
}

// Build triad from root note and triad type
export function buildTriadFromType(root, triadType) {
  const rootSemitone = noteToSemitone(root);
  const intervals = TRIADS[triadType];
  
  return intervals.map(interval => semitoneToNote(rootSemitone, interval));
}

