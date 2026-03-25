// Find initial triad position on fretboard

import { buildTriadFromDegrees } from '../data/triads';
import { findChordPositions, getStringSetsForVoices, chooseBestPosition, filterByFretSpan } from './fretboardUtils';
import { FRETBOARD_DATA } from './fretboardData';

/**
 * Find initial triad position
 * @param {Object} config - { root, scaleType }
 * @param {Array} initialDegrees - [1, 3, 5] for example
 * @param {Array} preferredStringSet - Optional preferred string set
 * @returns {Object|null} - Initial position or null
 */
export function findInitialPosition(config, initialDegrees = [1, 3, 5], preferredStringSet = null) {
  const { root, scaleType } = config;
  
  // Get notes for initial triad
  const notes = buildTriadFromDegrees(initialDegrees, root, scaleType);
  
  // Get all available string sets
  const allStringSets = getStringSetsForVoices(notes.length);
  
  // Always prioritize higher string sets (higher pitch = higher string numbers)
  // Sort by highest string number first
  const sortedByPitch = [...allStringSets].sort((a, b) => {
    const aMax = Math.max(...a);
    const bMax = Math.max(...b);
    return bMax - aMax; // Higher string numbers first
  });
  
  // If preferred string set is provided, put it first
  let stringSetsToTry;
  if (preferredStringSet) {
    const others = sortedByPitch.filter(s => JSON.stringify(s) !== JSON.stringify(preferredStringSet));
    stringSetsToTry = [preferredStringSet, ...others];
  } else {
    stringSetsToTry = sortedByPitch;
  }
  
  // Try each string set, prioritizing higher frets for higher string sets
  for (let i = 0; i < stringSetsToTry.length; i++) {
    const stringSet = stringSetsToTry[i];
    
    // For higher string sets, try higher frets first to leave room to descend
    // Try frets 8-17 first for highest string sets, then 0-17 if needed
    let bounds = { minFret: i < 2 ? 8 : 0, maxFret: 17 };
    let positions = findChordPositions(notes, stringSet, FRETBOARD_DATA, bounds);
    positions = filterByFretSpan(positions, 4);
    
    if (positions.length > 0) {
      // Choose position with highest average fret for higher string sets
      if (i < 2) {
        positions.sort((a, b) => {
          const aAvg = a.reduce((sum, p) => sum + p.fret, 0) / a.length;
          const bAvg = b.reduce((sum, p) => sum + p.fret, 0) / b.length;
          return bAvg - aAvg; // Higher frets first
        });
      }
      return {
        positions: positions[0],
        stringSet: stringSet,
        degrees: initialDegrees,
        notes: notes
      };
    }
    
    // If higher frets didn't work, try all frets
    if (i < 2) {
      bounds = { minFret: 0, maxFret: 17 };
      positions = findChordPositions(notes, stringSet, FRETBOARD_DATA, bounds);
      positions = filterByFretSpan(positions, 4);
      if (positions.length > 0) {
        // Still prefer higher frets
        positions.sort((a, b) => {
          const aAvg = a.reduce((sum, p) => sum + p.fret, 0) / a.length;
          const bAvg = b.reduce((sum, p) => sum + p.fret, 0) / b.length;
          return bAvg - aAvg;
        });
        return {
          positions: positions[0],
          stringSet: stringSet,
          degrees: initialDegrees,
          notes: notes
        };
      }
    }
  }
  
  return null;
}

