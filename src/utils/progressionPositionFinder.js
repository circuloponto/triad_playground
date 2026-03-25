import { FRETBOARD_DATA } from './fretboardData';
import { areEnharmonic } from './fretboardUtils';
import { getMaxFretSpan } from '../data/chords';

/**
 * Get appropriate string sets for a given voice count
 * @param {number} voiceCount - Number of voices (3-6)
 * @returns {Array} - Array of string set arrays
 */
export function getStringSetsForVoiceCount(voiceCount) {
  if (voiceCount === 3) {
    // Triads: use 3 adjacent strings
    return [[2, 1, 0], [3, 2, 1], [4, 3, 2], [5, 4, 3]];
  } else if (voiceCount === 4) {
    // 7th chords: use 4 adjacent strings
    return [[3, 2, 1, 0], [4, 3, 2, 1], [5, 4, 3, 2]];
  } else if (voiceCount === 5) {
    // 9th chords: use 5 adjacent strings
    return [[4, 3, 2, 1, 0], [5, 4, 3, 2, 1]];
  } else if (voiceCount === 6) {
    // Extended chords: use all 6 strings
    return [[5, 4, 3, 2, 1, 0]];
  }
  
  // Default to triads
  return [[2, 1, 0], [3, 2, 1], [4, 3, 2], [5, 4, 3]];
}

/**
 * Find all possible positions for a chord on the fretboard
 * @param {Array} notes - Array of note names for the chord
 * @param {number} voiceCount - Number of voices
 * @param {Object} currentPosition - Current position (optional, for filtering by direction)
 * @param {string} direction - 'ascending' or 'descending' (optional)
 * @returns {Array} - Array of position objects with {positions, stringSet, avgFret}
 */
export function findChordPositions(notes, voiceCount, currentPosition = null, direction = 'ascending') {
  const stringSets = getStringSetsForVoiceCount(voiceCount);
  const maxSpan = getMaxFretSpan(voiceCount);
  const allPositions = [];
  
  // Calculate current average fret if we have a current position
  let currentAvgFret = null;
  if (currentPosition && currentPosition.positions) {
    currentAvgFret = currentPosition.positions.reduce((sum, p) => sum + p.fret, 0) / currentPosition.positions.length;
  }
  
  for (const stringSet of stringSets) {
    // Find all positions for each note on each string
    const notePositionsPerString = stringSet.map(stringNum => {
      const positions = [];
      for (let fret = 0; fret < 18; fret++) {
        const fretNote = FRETBOARD_DATA[stringNum]?.[fret];
        if (fretNote && notes.some(n => n === fretNote || areEnharmonic(n, fretNote))) {
          positions.push({ string: stringNum, fret, note: fretNote });
        }
      }
      return positions;
    });
    
    // Generate all combinations
    const combinations = generateCombinations(notePositionsPerString);
    
    for (const combo of combinations) {
      // Check if all notes are present
      const comboNotes = new Set(combo.map(p => p.note));
      const uniqueNotes = new Set();
      
      for (const note of notes) {
        let found = false;
        for (const comboNote of comboNotes) {
          if (note === comboNote || areEnharmonic(note, comboNote)) {
            uniqueNotes.add(comboNote);
            found = true;
            break;
          }
        }
        if (!found) break;
      }
      
      // Must have all unique notes
      if (uniqueNotes.size !== notes.length) continue;
      
      // Check fret span
      const frets = combo.map(p => p.fret);
      const minFret = Math.min(...frets);
      const maxFret = Math.max(...frets);
      const span = maxFret - minFret;
      
      if (span <= maxSpan) {
        const avgFret = frets.reduce((sum, f) => sum + f, 0) / frets.length;
        
        // Sort positions by string (high to low)
        const sortedPositions = [...combo].sort((a, b) => b.string - a.string);
        
        allPositions.push({
          positions: sortedPositions,
          stringSet,
          avgFret,
          span
        });
      }
    }
  }
  
  return allPositions;
}

/**
 * Generate all combinations from arrays of positions
 * @param {Array} arrays - Array of arrays of positions
 * @returns {Array} - Array of combinations
 */
function generateCombinations(arrays) {
  if (arrays.length === 0) return [];
  if (arrays.length === 1) return arrays[0].map(item => [item]);
  
  const result = [];
  const restCombinations = generateCombinations(arrays.slice(1));
  
  for (const item of arrays[0]) {
    for (const restCombo of restCombinations) {
      result.push([item, ...restCombo]);
    }
  }
  
  return result;
}

/**
 * Calculate suggestions for the next chord in a progression
 * Similar to the suggestions mode algorithm but works with any chord type
 * 
 * @param {Object} currentPosition - Current position object
 * @param {Array} nextChordNotes - Notes for the next chord
 * @param {number} nextVoiceCount - Voice count for next chord
 * @param {string} direction - 'ascending' or 'descending'
 * @returns {Array} - Array of suggested positions sorted by proximity
 */
export function calculateProgressionSuggestions(currentPosition, nextChordNotes, nextVoiceCount, direction = 'ascending') {
  if (!currentPosition || !nextChordNotes || nextChordNotes.length === 0) {
    return [];
  }
  
  // Find all possible positions for the next chord
  const allPositions = findChordPositions(nextChordNotes, nextVoiceCount, currentPosition, direction);
  
  if (allPositions.length === 0) {
    return [];
  }
  
  // Calculate current average fret
  const currentAvgFret = currentPosition.positions.reduce((sum, p) => sum + p.fret, 0) / currentPosition.positions.length;
  const currentStringSet = currentPosition.stringSet || currentPosition.positions.map(p => p.string).sort((a, b) => b - a);
  
  // Separate by string set
  const onCurrentSet = [];
  const onOtherSets = [];
  
  for (const pos of allPositions) {
    const isSameSet = JSON.stringify(pos.stringSet) === JSON.stringify(currentStringSet);
    
    if (isSameSet) {
      onCurrentSet.push(pos);
    } else {
      onOtherSets.push(pos);
    }
  }
  
  // Filter by direction on current string set
  let filteredCurrentSet = onCurrentSet;
  if (direction === 'descending') {
    filteredCurrentSet = onCurrentSet.filter(p => p.avgFret < currentAvgFret);
  } else {
    filteredCurrentSet = onCurrentSet.filter(p => p.avgFret > currentAvgFret);
  }
  
  // Combine: prioritize current string set, then other sets
  const suggestions = [...filteredCurrentSet, ...onOtherSets];
  
  // Sort by distance from current position
  suggestions.sort((a, b) => {
    const distA = Math.abs(a.avgFret - currentAvgFret);
    const distB = Math.abs(b.avgFret - currentAvgFret);
    return distA - distB;
  });
  
  // Assign color indices
  suggestions.forEach((s, idx) => {
    s.colorIndex = idx;
  });
  
  return suggestions;
}

