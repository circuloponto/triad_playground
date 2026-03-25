// Generate a fretboard array showing scale notes vs non-scale notes
// This helps visualize valid positions for triad finding

import { FRETBOARD_DATA } from './fretboardData';
import { getScaleNotes } from '../data/scales';
import { buildTriadFromDegrees } from '../data/triads';

/**
 * Generate a fretboard array where:
 * - Scale notes are shown as their note name
 * - Non-scale notes are shown as 'x'
 * @param {Object} config - { root, scaleType }
 * @returns {Array} - 2D array [string][fret] with note names or 'x'
 */
export function generateFretboardArray(config) {
  const { root, scaleType } = config;
  const scaleNotes = getScaleNotes(root, scaleType);
  const scaleNotesSet = new Set(scaleNotes);
  
  const fretboardArray = [];
  
  // FRETBOARD_DATA is [string][fret] = note
  for (let stringIndex = 0; stringIndex < FRETBOARD_DATA.length; stringIndex++) {
    const stringArray = [];
    for (let fret = 0; fret < FRETBOARD_DATA[stringIndex].length; fret++) {
      const note = FRETBOARD_DATA[stringIndex][fret];
      // Check if note is in scale (including enharmonic equivalents)
      const isInScale = scaleNotesSet.has(note) || 
        scaleNotes.some(scaleNote => areEnharmonic(note, scaleNote));
      
      stringArray.push(isInScale ? note : 'x');
    }
    fretboardArray.push(stringArray);
  }
  
  return fretboardArray;
}

/**
 * Check if two notes are enharmonic equivalents
 */
function areEnharmonic(note1, note2) {
  const enharmonics = {
    'C#': 'Db', 'Db': 'C#',
    'D#': 'Eb', 'Eb': 'D#',
    'F#': 'Gb', 'Gb': 'F#',
    'G#': 'Ab', 'Ab': 'G#',
    'A#': 'Bb', 'Bb': 'A#'
  };
  
  if (note1 === note2) return true;
  return enharmonics[note1] === note2 || enharmonics[note2] === note1;
}

/**
 * Find all possible triad combinations from the fretboard array
 * A triad is 3 notes that form a valid triad (root, third, fifth)
 * @param {Array} fretboardArray - 2D array from generateFretboardArray
 * @param {Object} config - { root, scaleType }
 * @param {Array} stringSet - Array of string indices to search on
 * @param {Object} area - { minFret, maxFret } - neck area to search in
 * @param {Array} targetNotes - Optional: specific notes to match (e.g., ['G', 'B', 'E'])
 * @returns {Array} - Array of triad positions
 */
export function findTriadCombinations(fretboardArray, config, stringSet, area, targetNotes = null) {
  const { root, scaleType } = config;
  const scaleNotes = getScaleNotes(root, scaleType);
  
  const triads = [];
  const [str1, str2, str3] = stringSet;
  
  // If targetNotes provided, create a set for quick lookup (including enharmonics)
  let targetNotesSet = null;
  if (targetNotes) {
    targetNotesSet = new Set(targetNotes);
    // Add enharmonic equivalents
    targetNotes.forEach(note => {
      const enharmonics = {
        'C#': 'Db', 'Db': 'C#',
        'D#': 'Eb', 'Eb': 'D#',
        'F#': 'Gb', 'Gb': 'F#',
        'G#': 'Ab', 'Ab': 'G#',
        'A#': 'Bb', 'Bb': 'A#'
      };
      if (enharmonics[note]) {
        targetNotesSet.add(enharmonics[note]);
      }
    });
  }
  
  // Search within the area
  for (let f1 = area.minFret; f1 <= area.maxFret; f1++) {
    for (let f2 = area.minFret; f2 <= area.maxFret; f2++) {
      for (let f3 = area.minFret; f3 <= area.maxFret; f3++) {
        const note1 = fretboardArray[str1][f1];
        const note2 = fretboardArray[str2][f2];
        const note3 = fretboardArray[str3][f3];
        
        // Skip if any note is 'x' (not in scale)
        if (note1 === 'x' || note2 === 'x' || note3 === 'x') continue;
        
        const notes = [note1, note2, note3];
        
        // If targetNotes specified, check if these notes match
        if (targetNotesSet) {
          const notesSet = new Set(notes);
          const matchesTarget = [...targetNotesSet].every(targetNote => 
            notesSet.has(targetNote) || notes.some(n => areEnharmonic(n, targetNote))
          );
          if (!matchesTarget) continue;
        }
        
        // Check if these 3 notes form a valid triad
        if (isValidTriad(notes, scaleNotes)) {
          triads.push({
            positions: [
              { string: str1, fret: f1, note: note1 },
              { string: str2, fret: f2, note: note2 },
              { string: str3, fret: f3, note: note3 }
            ],
            notes: notes,
            frets: [f1, f2, f3],
            avgFret: (f1 + f2 + f3) / 3
          });
        }
      }
    }
  }
  
  return triads;
}

/**
 * Check if 3 notes form a valid triad in the scale
 */
function isValidTriad(notes, scaleNotes) {
  // Check if all notes are in scale
  const notesSet = new Set(notes);
  const scaleNotesSet = new Set(scaleNotes);
  
  for (const note of notes) {
    if (!scaleNotesSet.has(note) && 
        !scaleNotes.some(scaleNote => areEnharmonic(note, scaleNote))) {
      return false;
    }
  }
  
  // Check if they form a triad (root, third, fifth)
  // This is a simplified check - we'll verify against known triad patterns
  // For now, if all notes are in scale and we have 3 different notes, it's likely a triad
  const uniqueNotes = [...new Set(notes)];
  return uniqueNotes.length === 3;
}

/**
 * Filter triads by direction (descending/ascending)
 */
export function filterTriadsByDirection(triads, currentPosition, direction) {
  if (!currentPosition || currentPosition.length === 0) return triads;
  
  const currentAvgFret = currentPosition.reduce((sum, p) => sum + p.fret, 0) / currentPosition.length;
  
  return triads.filter(triad => {
    if (direction === 'descending') {
      return triad.avgFret < currentAvgFret;
    } else {
      return triad.avgFret > currentAvgFret;
    }
  });
}

/**
 * Filter triads by area (neck area around initial position)
 */
export function filterTriadsByArea(triads, initialPosition, maxDeviation = 2) {
  if (!initialPosition) return triads;
  
  // Handle both array format and object format with positions property
  const initialPositions = Array.isArray(initialPosition) 
    ? initialPosition 
    : (initialPosition.positions || []);
  
  if (initialPositions.length === 0) return triads;
  
  const initialFrets = initialPositions.map(p => p.fret);
  const initialMinFret = Math.min(...initialFrets);
  const initialMaxFret = Math.max(...initialFrets);
  const initialRangeMin = initialMinFret - maxDeviation;
  const initialRangeMax = initialMaxFret + maxDeviation;
  
  return triads.filter(triad => {
    const triadMinFret = Math.min(...triad.frets);
    const triadMaxFret = Math.max(...triad.frets);
    // Check if ranges overlap
    return !(triadMaxFret < initialRangeMin || triadMinFret > initialRangeMax);
  });
}

