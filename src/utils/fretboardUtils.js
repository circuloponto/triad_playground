// Fretboard utilities

// Standard guitar tuning (low to high: E A D G B E)
const STRING_TUNINGS = ['E', 'A', 'D', 'G', 'B', 'E'];
const NUM_STRINGS = 6;
const NUM_FRETS = 18; // Based on your arrayFretboard

// Get note at specific string and fret
export function getNoteAtPosition(stringIndex, fret, fretboard) {
  // stringIndex: 0-5 (0 = low E, 5 = high E)
  // fret: 0-17
  if (stringIndex < 0 || stringIndex >= NUM_STRINGS || fret < 0 || fret >= NUM_FRETS) {
    return null;
  }
  return fretboard[stringIndex][fret];
}

// Find all positions of a note on a specific string
export function findNoteOnString(note, stringIndex, fretboard, bounds = { minFret: 0, maxFret: NUM_FRETS - 1 }) {
  const positions = [];
  for (let fret = bounds.minFret; fret <= bounds.maxFret; fret++) {
    const noteAtFret = getNoteAtPosition(stringIndex, fret, fretboard);
    if (noteAtFret === note || areEnharmonic(noteAtFret, note)) {
      positions.push({ string: stringIndex, fret, note: noteAtFret });
    }
  }
  return positions;
}

// Find all positions of a note on multiple strings
export function findNoteOnStrings(note, stringIndices, fretboard, bounds) {
  const allPositions = [];
  stringIndices.forEach(stringIndex => {
    const positions = findNoteOnString(note, stringIndex, fretboard, bounds);
    allPositions.push(...positions);
  });
  return allPositions;
}

// Check if two notes are enharmonic equivalents
export function areEnharmonic(note1, note2) {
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

// Generate string sets for given number of voices
export function getStringSetsForVoices(numVoices) {
  const sets = [];
  // Generate string sets from highest pitch (index 0) to lowest pitch (last index)
  // On guitar: string 0 = highest pitch, string 5 = lowest pitch
  // String sets should be in descending order (highest string number first = lower pitch)
  // Index 0: [2,1,0] (highest pitch - strings 2,1,0)
  // Index 1: [3,2,1]
  // Index 2: [4,3,2]
  // Index 3: [5,4,3] (lowest pitch - strings 5,4,3)
  for (let i = 0; i <= NUM_STRINGS - numVoices; i++) {
    const set = [];
    for (let j = 0; j < numVoices; j++) {
      set.push(i + j); // Start from i, go up: [0,1,2], [1,2,3], [2,3,4], [3,4,5]
    }
    // Reverse to get descending order: [2,1,0], [3,2,1], [4,3,2], [5,4,3]
    set.reverse();
    sets.push(set);
  }
  return sets;
}

// Get next string set based on direction
export function getNextStringSet(currentStringSet, direction, numVoices) {
  const allStringSets = getStringSetsForVoices(numVoices);
  const currentIndex = allStringSets.findIndex(set => 
    JSON.stringify(set) === JSON.stringify(currentStringSet)
  );
  
  if (currentIndex === -1) {
    // Current set not found, return first available
    return allStringSets[0];
  }
  
  if (direction === 'ascending') {
    // Move to higher-pitched strings (lower string numbers/index)
    if (currentIndex > 0) {
      return allStringSets[currentIndex - 1];
    }
    // Already at highest, return null or wrap?
    return null;
  } else {
    // Move to lower-pitched strings (higher string numbers/index)
    if (currentIndex < allStringSets.length - 1) {
      return allStringSets[currentIndex + 1];
    }
    // Already at lowest, return null or wrap?
    return null;
  }
}

// Find all possible chord positions on a string set
export function findChordPositions(chordNotes, stringSet, fretboard, bounds) {
  // chordNotes: array of note names like ['C', 'E', 'G']
  // stringSet: array of string indices like [5, 4, 3]
  // Returns array of possible positions
  
  if (chordNotes.length !== stringSet.length) {
    return []; // Can't place chord if voices don't match strings
  }
  
  // Find all positions for each note on ANY string in the string set
  // This allows more flexibility - any note can be on any string in the set
  const notePositions = chordNotes.map((note) => {
    // Find this note on all strings in the string set
    const allPositions = [];
    stringSet.forEach(stringIndex => {
      const positions = findNoteOnString(note, stringIndex, fretboard, bounds);
      allPositions.push(...positions);
    });
    return allPositions;
  });
  
  // Generate all valid combinations
  return generateValidCombinations(notePositions, stringSet);
}

// Generate valid combinations where each string is used once
function generateValidCombinations(notePositions, stringSet) {
  // notePositions: array of arrays, each containing positions for one note
  // Returns array of complete chord positions
  
  if (notePositions.length === 0) return [];
  if (notePositions.some(positions => positions.length === 0)) return [];
  
  const combinations = [];
  
  function backtrack(currentCombination, index) {
    if (index === notePositions.length) {
      // Check that all strings are used exactly once
      const usedStrings = currentCombination.map(pos => pos.string);
      const uniqueStrings = [...new Set(usedStrings)];
      if (uniqueStrings.length === stringSet.length) {
        combinations.push([...currentCombination]);
      }
      return;
    }
    
    // Try each position for current note
    for (const position of notePositions[index]) {
      // Check if this string is already used
      const stringUsed = currentCombination.some(pos => pos.string === position.string);
      if (!stringUsed) {
        currentCombination.push(position);
        backtrack(currentCombination, index + 1);
        currentCombination.pop();
      }
    }
  }
  
  backtrack([], 0);
  return combinations;
}

// Calculate movement distance between two positions
export function calculateMovement(currentPosition, nextPosition) {
  // currentPosition and nextPosition are arrays of {string, fret, note}
  if (currentPosition.length !== nextPosition.length) {
    return Infinity; // Can't compare different sized chords
  }
  
  let totalMovement = 0;
  for (let i = 0; i < currentPosition.length; i++) {
    const current = currentPosition[i];
    const next = nextPosition[i];
    
    // Calculate distance: fret difference + string difference (weighted)
    const fretDiff = Math.abs(current.fret - next.fret);
    const stringDiff = Math.abs(current.string - next.string);
    totalMovement += fretDiff + (stringDiff * 2); // Weight string changes more
  }
  
  return totalMovement;
}

// Filter positions by fret span
// For diminished triads: use inclusive span (maxFret - minFret + 1) with maxSpan = 5
// For normal triads: use exclusive span (maxFret - minFret) with maxSpan = 2
export function filterByFretSpan(positions, maxSpan = 5, isDiminished = false) {
  return positions.filter(position => {
    if (position.length === 0) return false;
    const frets = position.map(pos => pos.fret);
    const minFret = Math.min(...frets);
    const maxFret = Math.max(...frets);
    // Use inclusive span for diminished triads, exclusive for normal triads
    const span = isDiminished ? (maxFret - minFret + 1) : (maxFret - minFret);
    return span <= maxSpan;
  });
}

/**
 * Calculate approximate pitch value for a position
 * Lower values = lower pitch, higher values = higher pitch
 * Used to check if positions are in similar octave ranges
 */
export function calculatePitchValue(position) {
  if (!position || position.length === 0) return 0;
  // Average pitch: lower string index = lower pitch, higher fret = higher pitch
  // Weight string more heavily as it has bigger impact on octave
  const avgString = position.reduce((sum, p) => sum + p.string, 0) / position.length;
  const avgFret = position.reduce((sum, p) => sum + p.fret, 0) / position.length;
  // String index 0 is lowest pitch, so invert: (5 - string) gives higher value for higher pitch strings
  // Multiply by 12 to approximate semitones per string, add fret
  return (5 - avgString) * 12 + avgFret;
}

/**
 * Check if two positions are in similar octave range
 * Returns true if pitch difference is within acceptable range (within ~12 semitones = 1 octave)
 */
export function areInSameOctaveRange(position1, position2, maxOctaveDifference = 1) {
  const pitch1 = calculatePitchValue(position1);
  const pitch2 = calculatePitchValue(position2);
  const pitchDiff = Math.abs(pitch1 - pitch2);
  const maxDiff = maxOctaveDifference * 12; // 12 semitones per octave
  return pitchDiff <= maxDiff;
}

/**
 * Calculate average fret position (center of the chord)
 */
export function calculateAverageFret(position) {
  if (!position || position.length === 0) return 0;
  const frets = position.map(p => p.fret);
  return frets.reduce((sum, fret) => sum + fret, 0) / frets.length;
}

/**
 * Check if position is within acceptable range of INITIAL position (not current!)
 * Keeps progression in the same area of the fretboard
 * IMPORTANT: This always compares to INITIAL position, never current position
 */
export function isWithinPositionArea(position, initialPosition, maxFretDeviation = 5) {
  if (!initialPosition || !initialPosition.positions) return true; // No initial position, allow all
  
  const initialAvgFret = calculateAverageFret(initialPosition.positions);
  const positionAvgFret = calculateAverageFret(position);
  const fretDeviation = Math.abs(positionAvgFret - initialAvgFret);
  
  const isWithin = fretDeviation <= maxFretDeviation;
  
  if (!isWithin) {
    console.log('🚫 Position outside area (deviation from INITIAL):', {
      initialAvgFret: initialAvgFret.toFixed(2),
      positionAvgFret: positionAvgFret.toFixed(2),
      fretDeviation: fretDeviation.toFixed(2),
      maxFretDeviation,
      initialPosition: initialPosition.positions.map(p => `${p.string}:${p.fret}:${p.note}`),
      position: position.map(p => `${p.string}:${p.fret}:${p.note}`)
    });
  }
  
  return isWithin;
}

/**
 * Filter positions to keep them in same octave range and position area
 * IMPORTANT: Area check is ALWAYS relative to INITIAL position, not current position
 */
export function filterByOctaveAndArea(positions, currentPosition, initialPosition, maxOctaveDifference = 1, maxFretDeviation = 4) {
  return positions.filter(position => {
    // Check octave range (compared to current position)
    if (currentPosition && currentPosition.length > 0) {
      if (!areInSameOctaveRange(position, currentPosition, maxOctaveDifference)) {
        return false;
      }
    }
    
    // Check position area - ALWAYS compared to INITIAL position (not current!)
    // Check if position's frets are within 2 frets (left/right) of initial position's frets
    if (initialPosition && initialPosition.positions) {
      const initialFrets = initialPosition.positions.map(p => p.fret).sort((a, b) => a - b);
      const initialMinFret = Math.min(...initialFrets);
      const initialMaxFret = Math.max(...initialFrets);
      
      const posFrets = position.map(p => p.fret).sort((a, b) => a - b);
      const posMinFret = Math.min(...posFrets);
      const posMaxFret = Math.max(...posFrets);
      
      // Check if position's fret range overlaps with initial's range expanded by maxFretDeviation on each side
      const initialRangeMin = initialMinFret - maxFretDeviation;
      const initialRangeMax = initialMaxFret + maxFretDeviation;
      const overlaps = !(posMaxFret < initialRangeMin || posMinFret > initialRangeMax);
      
      if (!overlaps) {
        console.log('🚫 filterByOctaveAndArea: Position rejected - not within range of INITIAL:', {
          position: position.map(p => `${p.string}:${p.fret}:${p.note}`),
          initialFrets: initialFrets,
          initialRange: `[${initialRangeMin}, ${initialRangeMax}]`,
          posFrets: posFrets,
          posRange: `[${posMinFret}, ${posMaxFret}]`,
          maxDeviation: maxFretDeviation,
          initialPosition: initialPosition.positions.map(p => `${p.string}:${p.fret}:${p.note}`)
        });
        return false;
      }
    }
    
    return true;
  });
}

// Choose best position based on minimal movement
// If initialPosition is null, skip area filtering (already done by caller)
export function chooseBestPosition(possiblePositions, currentPosition, initialPosition = null) {
  if (possiblePositions.length === 0) return null;
  
  // Filter out positions with fret span > 5
  const playablePositions = filterByFretSpan(possiblePositions, 5);
  
  if (playablePositions.length === 0) {
    // If no playable positions, return null
    return null;
  }
  
  // Filter by octave and position area (only if initialPosition is provided)
  let filteredPositions = playablePositions;
  if (initialPosition) {
    filteredPositions = filterByOctaveAndArea(playablePositions, currentPosition, initialPosition);
    
    console.log('🎯 Position filtering:', {
      totalPlayable: playablePositions.length,
      afterOctaveAndAreaFilter: filteredPositions.length,
      hasInitialPosition: !!initialPosition,
      initialAvgFret: initialPosition?.positions ? calculateAverageFret(initialPosition.positions).toFixed(2) : 'N/A'
    });
    
    if (filteredPositions.length === 0) {
      // If no positions are within octave/area range, log but allow fallback
      // This allows string set switching to find positions that might be in range
      console.warn('⚠️ No positions in octave/area range on current set');
      
      if (initialPosition && initialPosition.positions) {
        const initialAvgFret = calculateAverageFret(initialPosition.positions);
        console.warn('⚠️ Current set positions:', {
          initialAvgFret: initialAvgFret.toFixed(2),
          playablePositions: playablePositions.map(pos => ({
            avgFret: calculateAverageFret(pos).toFixed(2),
            deviationFromInitial: Math.abs(calculateAverageFret(pos) - initialAvgFret).toFixed(2),
            position: pos.map(p => `${p.string}:${p.fret}:${p.note}`)
          }))
        });
      }
      
      // Return null to allow string set switching - the next string set might have valid positions
      return null;
    }
  }
  
  if (!currentPosition || currentPosition.length === 0) {
    return filteredPositions[0]; // Just return first if no current position
  }
  
  // Prefer positions closer to initial position if available
  if (initialPosition && initialPosition.positions) {
    return filteredPositions.reduce((best, candidate) => {
      const bestMovement = calculateMovement(currentPosition, best);
      const candidateMovement = calculateMovement(currentPosition, candidate);
      
      // Also consider distance from initial position
      const bestFromInitial = calculateMovement(initialPosition.positions, best);
      const candidateFromInitial = calculateMovement(initialPosition.positions, candidate);
      
      // Weight: 70% current movement, 30% initial position distance
      const bestScore = bestMovement * 0.7 + bestFromInitial * 0.3;
      const candidateScore = candidateMovement * 0.7 + candidateFromInitial * 0.3;
      
      return candidateScore < bestScore ? candidate : best;
    });
  }
  
  return filteredPositions.reduce((best, candidate) => {
    const bestMovement = calculateMovement(currentPosition, best);
    const candidateMovement = calculateMovement(currentPosition, candidate);
    return candidateMovement < bestMovement ? candidate : best;
  });
}

