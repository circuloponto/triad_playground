// Pre-compute all possible positions for all triads in a cycle
// This allows us to search from a pre-computed set instead of searching the entire fretboard each time

import { findChordPositions, getStringSetsForVoices, filterByFretSpan } from './fretboardUtils';
import { getScaleDegreeNote } from '../data/scales';
import { areEnharmonic } from './fretboardUtils';

/**
 * Pre-compute all possible positions for all triads in a cycle
 * @param {Array} allTriadsInCycle - Array of triad objects from calculateAllTriadsInCycle
 * @param {Object} fretboard - FRETBOARD_DATA
 * @returns {Object} - Map of triad index to all possible positions
 *   Format: {
 *     '0': { degrees: [1,3,5], notes: ['C','E','G'], allPositions: [[...], [...], ...] },
 *     '1': { degrees: [2,4,6], notes: ['D','F','A'], allPositions: [[...], [...], ...] },
 *     ...
 *   }
 */
export function precomputeAllTriadPositions(allTriadsInCycle, fretboard) {
  const precomputed = {};
  
  // Get all string sets (for 3 voices)
  const allStringSets = getStringSetsForVoices(3);
  
  allTriadsInCycle.forEach((triad, index) => {
    const { degrees, notes } = triad;
    
    // Check if this is a diminished triad
    const seventhDegreeNote = getScaleDegreeNote('C', 'major', 7); // We'll need config, but for now use C major
    const isDiminishedTriad = notes.some(note => 
      note === seventhDegreeNote || areEnharmonic(note, seventhDegreeNote)
    );
    const maxSpan = isDiminishedTriad ? 5 : 3;
    
    // Find all positions for this triad on all string sets
    const allPositions = [];
    
    allStringSets.forEach(stringSet => {
      // Find all positions on this string set
      const positions = findChordPositions(
        notes,
        stringSet,
        fretboard,
        { minFret: 0, maxFret: 17 } // Full fretboard
      );
      
      // Filter by fret span
      const playablePositions = filterByFretSpan(positions, maxSpan, isDiminishedTriad);
      
      // Add to all positions
      allPositions.push(...playablePositions);
    });
    
    // Store precomputed data (use string key to match array index)
    precomputed[String(index)] = {
      degrees: [...degrees],
      notes: [...notes],
      allPositions: allPositions,
      isDiminishedTriad: isDiminishedTriad
    };
  });

  return precomputed;
}

/**
 * Pre-compute with config (to properly detect diminished triads)
 */
export function precomputeAllTriadPositionsWithConfig(allTriadsInCycle, fretboard, config) {
  const precomputed = {};
  const { root, scaleType } = config;
  
  // Get all string sets (for 3 voices)
  const allStringSets = getStringSetsForVoices(3);
  
  allTriadsInCycle.forEach((triad, index) => {
    const { degrees, notes } = triad;
    
    // Check if this is a diminished triad
    const seventhDegreeNote = getScaleDegreeNote(root, scaleType, 7);
    const isDiminishedTriad = notes.some(note => 
      note === seventhDegreeNote || areEnharmonic(note, seventhDegreeNote)
    );
    const maxSpan = isDiminishedTriad ? 5 : 3;
    
    // Find all positions for this triad on all string sets
    const allPositions = [];
    
    allStringSets.forEach(stringSet => {
      // Find all positions on this string set
      const positions = findChordPositions(
        notes,
        stringSet,
        fretboard,
        { minFret: 0, maxFret: 17 } // Full fretboard
      );
      
      // Filter by fret span
      const playablePositions = filterByFretSpan(positions, maxSpan, isDiminishedTriad);
      
      // Add to all positions
      allPositions.push(...playablePositions);
    });
    
    // Store precomputed data (use string key to match array index)
    precomputed[String(index)] = {
      degrees: [...degrees],
      notes: [...notes],
      allPositions: allPositions,
      isDiminishedTriad: isDiminishedTriad
    };
    
    console.log(`📦 Precomputed triad ${index}:`, {
      degrees,
      notes,
      positionsFound: allPositions.length,
      isDiminishedTriad
    });
  });

  console.log('✅ Precomputation complete:', {
    totalTriads: Object.keys(precomputed).length,
    totalPositions: Object.values(precomputed).reduce((sum, t) => sum + t.allPositions.length, 0)
  });

  return precomputed;
}

