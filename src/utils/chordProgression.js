// Main chord progression logic

import { getNextTriadDegrees } from '../data/cycles';
import { buildTriadFromDegrees } from '../data/triads';
import { findChordPositions, getStringSetsForVoices, chooseBestPosition, filterByFretSpan, findNoteOnString, areEnharmonic, calculateAverageFret } from './fretboardUtils';
import { identifyTriadVoices } from './triadIdentification';
import { getScaleDegreeNote } from '../data/scales';

/**
 * Get next chord position on fretboard
 * @param {Object} currentPosition - Current chord position
 * @param {Array} currentDegrees - Current scale degrees [1, 3, 5]
 * @param {Object} cycle - Cycle definition with voices
 * @param {Object} config - Configuration { root, scaleType, triadType }
 * @param {Object} state - Fretboard state { currentStringSet, direction, bounds, fretboard }
 * @returns {Object|null} - Next chord position or null if impossible
 */

/**
 * Check if we've reached a limit zone (can't continue on current string set)
 */
function hasReachedLimit(currentPosition, direction, bounds) {
  if (!currentPosition || currentPosition.length === 0) return false;

  const frets = currentPosition.map(pos => pos.fret);
  const minFret = Math.min(...frets);
  const maxFret = Math.max(...frets);

  // Check if we're at the edge of playable range
  if (direction === 'descending') {
    // Descending: limit is when we hit fret 0 (open string)
    return minFret === 0;
  } else {
    // Ascending: limit is when we hit the last fret (fret 18)
    return maxFret >= 18;
  }
}

/**
 * Filter positions by direction - only keep positions that move in the correct direction
 * @param {Array} positions - Array of position arrays
 * @param {Array} currentPosition - Current position
 * @param {string} direction - 'ascending' or 'descending'
 * @returns {Array} - Filtered positions
 */
function filterByDirection(positions, currentPosition, direction) {
  if (!currentPosition || currentPosition.length === 0) return positions;

  const currentFrets = currentPosition.map(pos => pos.fret);
  const currentMinFret = Math.min(...currentFrets);
  const currentMaxFret = Math.max(...currentFrets);
  const currentAvgFret = currentFrets.reduce((sum, f) => sum + f, 0) / currentFrets.length;

  return positions.filter(position => {
    const positionFrets = position.map(pos => pos.fret);
    const positionMinFret = Math.min(...positionFrets);
    const positionMaxFret = Math.max(...positionFrets);
    const positionAvgFret = positionFrets.reduce((sum, f) => sum + f, 0) / positionFrets.length;

    if (direction === 'descending') {
      // For descending, new position should be lower in pitch (lower frets)
      // Check if average fret is lower, or at least min fret is lower
      return positionAvgFret < currentAvgFret || positionMinFret < currentMinFret;
    } else {
      // For ascending, new position should be higher in pitch (higher frets)
      // Check if average fret is higher, or at least max fret is higher
      return positionAvgFret > currentAvgFret || positionMaxFret > currentMaxFret;
    }
  });
}

/**
 * Get next string set based on direction
 */
function getNextStringSet(currentStringSet, direction, allStringSets) {
  console.log('🔵 getNextStringSet called:', {
    currentStringSet: JSON.stringify(currentStringSet),
    direction,
    allStringSets: allStringSets.map((s, i) => `[${i}]: ${JSON.stringify(s)}`)
  });

  const currentIndex = allStringSets.findIndex(set =>
    JSON.stringify(set) === JSON.stringify(currentStringSet)
  );

  console.log('🔵 Current index:', currentIndex, 'out of', allStringSets.length);

  if (currentIndex === -1) {
    console.error('❌ getNextStringSet: Current string set not found!', {
      currentStringSet: JSON.stringify(currentStringSet),
      allStringSets: allStringSets.map(s => JSON.stringify(s))
    });
    return null;
  }

  if (direction === 'descending') {
    // Descending: go to lower-pitched strings (higher index in array)
    // String sets are ordered: [2,1,0] (index 0, highest pitch) -> [3,2,1] -> [4,3,2] -> [5,4,3] (index 3, lowest pitch)
    if (currentIndex < allStringSets.length - 1) {
      const nextSet = allStringSets[currentIndex + 1];
      console.log('🟢 Descending: next string set:', JSON.stringify(nextSet), 'at index', currentIndex + 1);
      return nextSet;
    }
    console.log('❌ Descending: already at last string set');
  } else {
    // Ascending: go to higher-pitched strings (lower index in array)
    if (currentIndex > 0) {
      const nextSet = allStringSets[currentIndex - 1];
      console.log('🟢 Ascending: next string set:', JSON.stringify(nextSet), 'at index', currentIndex - 1);
      return nextSet;
    }
    console.log('❌ Ascending: already at first string set');
  }

  return null; // Can't go further in this direction
}

/**
 * Find current triad on a different string set, preserving voice-to-string mapping
 */
function findCurrentTriadOnStringSet(currentPosition, currentDegrees, currentStringSet, newStringSet, config, fretboard, direction) {
  const { root, scaleType } = config;
  const currentNotes = buildTriadFromDegrees(currentDegrees, root, scaleType);

  // Check if current triad is diminished (contains 7th scale degree)
  const seventhDegreeNote = getScaleDegreeNote(root, scaleType, 7);
  const isDiminishedTriad = currentNotes.some(note =>
    note === seventhDegreeNote || areEnharmonic(note, seventhDegreeNote)
  );
  const maxSpan = isDiminishedTriad ? 5 : 4;

  console.log('🔍 findCurrentTriadOnStringSet:', {
    currentNotes,
    currentDegrees,
    currentStringSet: JSON.stringify(currentStringSet),
    newStringSet: JSON.stringify(newStringSet),
    currentPosition: currentPosition.map(p => `${p.string}:${p.fret}:${p.note}`),
    direction
  });

  // Identify which voice (root, third, fifth) is on which string in current position
  const triadVoices = identifyTriadVoices(currentDegrees);
  if (!triadVoices) {
    console.log('❌ Cannot identify triad voices');
    return null;
  }

  console.log('🔍 Triad voices:', triadVoices);

  // Map each voice to its string in the current position
  // currentPosition contains {string, fret, note} objects
  // We need to find which note corresponds to which voice
  const voiceToStringMap = {};

  // Get the notes for each voice
  const rootNote = currentNotes[currentDegrees.indexOf(triadVoices.root)];
  const thirdNote = currentNotes[currentDegrees.indexOf(triadVoices.third)];
  const fifthNote = currentNotes[currentDegrees.indexOf(triadVoices.fifth)];

  console.log('🔍 Voice notes:', { rootNote, thirdNote, fifthNote });

  // Find which string each voice is on in the current position
  currentPosition.forEach((pos) => {
    if (pos.note === rootNote || areEnharmonic(pos.note, rootNote)) {
      voiceToStringMap.root = pos.string;
    } else if (pos.note === thirdNote || areEnharmonic(pos.note, thirdNote)) {
      voiceToStringMap.third = pos.string;
    } else if (pos.note === fifthNote || areEnharmonic(pos.note, fifthNote)) {
      voiceToStringMap.fifth = pos.string;
    }
  });

  console.log('🔍 Voice to string map:', voiceToStringMap);

  // Determine the order of strings in current string set (from highest to lowest pitch)
  const currentStringOrder = [...currentStringSet].sort((a, b) => b - a);

  // Map each voice to its position index in the current string set
  const rootStringIndex = currentStringOrder.indexOf(voiceToStringMap.root);
  const thirdStringIndex = currentStringOrder.indexOf(voiceToStringMap.third);
  const fifthStringIndex = currentStringOrder.indexOf(voiceToStringMap.fifth);

  console.log('🔍 String indices:', {
    currentStringOrder,
    rootStringIndex,
    thirdStringIndex,
    fifthStringIndex
  });

  // Now map to new string set - preserve the relative order
  // newStringSet is also ordered from highest to lowest pitch
  const newStringOrder = [...newStringSet].sort((a, b) => b - a);

  console.log('🔍 New string order:', newStringOrder);

  // Search entire fretboard when switching string sets - no restrictions
  const bounds = { minFret: 0, maxFret: 17 };

  console.log('🔍 Bounds (full fretboard):', bounds);

  // Find positions for each voice on its corresponding string in new string set
  const rootString = newStringOrder[rootStringIndex];
  const thirdString = newStringOrder[thirdStringIndex];
  const fifthString = newStringOrder[fifthStringIndex];

  console.log('🔍 Assigned strings:', {
    rootString,
    thirdString,
    fifthString,
    rootStringIndex,
    thirdStringIndex,
    fifthStringIndex
  });

  if (rootString === undefined || thirdString === undefined || fifthString === undefined ||
    rootStringIndex === -1 || thirdStringIndex === -1 || fifthStringIndex === -1) {
    console.log('⚠️ Mapping failed, trying fallback general search');
    // Fallback to general search if mapping fails
    const positions = findChordPositions(currentNotes, newStringSet, fretboard, bounds);
    const playablePositions = filterByFretSpan(positions, maxSpan, isDiminishedTriad);
    console.log('🔍 Fallback search results:', {
      foundPositions: positions.length,
      playablePositions: playablePositions.length
    });
    if (playablePositions.length > 0) {
      return {
        positions: playablePositions[0],
        stringSet: newStringSet,
        degrees: currentDegrees,
        notes: currentNotes
      };
    }
    console.log('❌ Fallback search failed');
    return null;
  }

  // Find fret positions for each note on its assigned string
  const rootPositions = findNoteOnString(rootNote, rootString, fretboard, bounds);
  const thirdPositions = findNoteOnString(thirdNote, thirdString, fretboard, bounds);
  const fifthPositions = findNoteOnString(fifthNote, fifthString, fretboard, bounds);

  console.log('🔍 Found positions:', {
    rootNote,
    rootString,
    rootPositions: rootPositions.map(p => `${p.fret}:${p.note}`),
    thirdNote,
    thirdString,
    thirdPositions: thirdPositions.map(p => `${p.fret}:${p.note}`),
    fifthNote,
    fifthString,
    fifthPositions: fifthPositions.map(p => `${p.fret}:${p.note}`)
  });

  // Find a combination where all three are within 5 frets (to accommodate diminished triads)
  let bestSpan = Infinity;
  let bestCombination = null;

  for (const rootPos of rootPositions) {
    for (const thirdPos of thirdPositions) {
      for (const fifthPos of fifthPositions) {
        const positions = [rootPos, thirdPos, fifthPos];
        const frets = positions.map(p => p.fret);
        const minFret = Math.min(...frets);
        const maxFret = Math.max(...frets);
        // Use inclusive span for diminished triads, exclusive for normal triads
        const span = isDiminishedTriad ? (maxFret - minFret + 1) : (maxFret - minFret);

        console.log(`🔍 Trying combination: ${positions.map(p => `${p.string}:${p.fret}`).join(', ')}, span: ${span} (${isDiminishedTriad ? 'inclusive' : 'exclusive'}), maxSpan: ${maxSpan}, isDiminished: ${isDiminishedTriad}`);

        if (span <= maxSpan) {
          // Found valid position - order by string (highest to lowest)
          positions.sort((a, b) => b.string - a.string);
          console.log('✅ Found valid position:', positions.map(p => `${p.string}:${p.fret}:${p.note}`));
          return {
            positions: positions,
            stringSet: newStringSet,
            degrees: currentDegrees,
            notes: currentNotes
          };
        }

        // Track best span for debugging
        if (span < bestSpan) {
          bestSpan = span;
          bestCombination = positions.map(p => `${p.string}:${p.fret}:${p.note}`).join(', ');
        }
      }
    }
  }

  console.log(`❌ No valid combination found within 5-fret span. Best span: ${bestSpan}, combination: ${bestCombination}`);
  return null;
}

/**
 * Find index of triad in allTriadsInCycle by comparing degrees
 */
function findTriadIndex(degrees, allTriadsInCycle) {
  if (!allTriadsInCycle || allTriadsInCycle.length === 0) {
    console.log('⚠️ findTriadIndex: allTriadsInCycle is empty or null');
    return -1;
  }

  const sortedTarget = [...degrees].sort((a, b) => a - b);

  for (let i = 0; i < allTriadsInCycle.length; i++) {
    const triad = allTriadsInCycle[i];
    const sortedTriad = [...triad.degrees].sort((a, b) => a - b);
    if (JSON.stringify(sortedTarget) === JSON.stringify(sortedTriad)) {
      console.log(`✅ Found triad index ${i} for degrees [${degrees.join(',')}]`);
      return i;
    }
  }

  console.log(`❌ Could not find triad index for degrees [${degrees.join(',')}]`);
  return -1;
}

export function getNextChordPosition(arg1, arg2, arg3, arg4, arg5) {
  let currentPosition, currentDegrees, cycle, config, state;

  // Support for single object argument (LinearMode style)
  if (arg2 === undefined && arg1 && arg1.currentPosition) {
    const params = arg1;
    currentPosition = params.currentPosition;
    currentDegrees = params.currentDegrees;
    cycle = params.cycle;
    config = params.config;

    // Construct state from params
    state = {
      currentStringSet: params.currentStringSet,
      direction: params.direction,
      bounds: params.bounds || { minFret: 0, maxFret: 17 },
      fretboard: params.fretboard,
      initialPosition: params.initialPosition,
      precomputedPositions: params.precomputedPositions,
      allTriadsInCycle: params.allTriadsInCycle,
      neckArea: params.neckArea
    };
  } else {
    // Legacy 5-argument style
    currentPosition = arg1;
    currentDegrees = arg2;
    cycle = arg3;
    config = arg4;
    state = arg5;
  }

  if (!config || !state) {
    console.error('❌ getNextChordPosition: Missing config or state', { config, state });
    return null;
  }

  const { root, scaleType } = config;
  const { currentStringSet, direction, bounds, fretboard, initialPosition, precomputedPositions, allTriadsInCycle } = state;

  // STEP 1: Calculate next triad's scale degrees
  const nextDegrees = getNextTriadDegrees(currentDegrees, cycle);
  const nextNotes = buildTriadFromDegrees(nextDegrees, root, scaleType);

  // Check if we have precomputed positions - if so, use them!
  const nextTriadIndex = findTriadIndex(nextDegrees, allTriadsInCycle);
  // Use String() to ensure key matching works (precomputed uses string keys)
  const hasPrecomputed = precomputedPositions && nextTriadIndex >= 0 && precomputedPositions[String(nextTriadIndex)] && precomputedPositions[String(nextTriadIndex)].allPositions.length > 0;

  console.log('🔍 Precomputation check:', {
    hasPrecomputedPositions: !!precomputedPositions,
    hasAllTriadsInCycle: !!allTriadsInCycle,
    allTriadsLength: allTriadsInCycle?.length || 0,
    nextTriadIndex,
    nextDegrees,
    precomputedKeys: precomputedPositions ? Object.keys(precomputedPositions) : [],
    hasPrecomputed,
    precomputedCount: hasPrecomputed ? precomputedPositions[nextTriadIndex].allPositions.length : 0
  });

  if (hasPrecomputed) {
    console.log('✅ Using precomputed positions for triad:', {
      index: nextTriadIndex,
      degrees: nextDegrees,
      notes: nextNotes,
      totalPrecomputedPositions: precomputedPositions[String(nextTriadIndex)].allPositions.length
    });
  } else {
    console.log('⚠️ NOT using precomputed positions - falling back to fretboard search', {
      hasPrecomputedPositions: !!precomputedPositions,
      nextTriadIndex,
      hasIndex: nextTriadIndex >= 0 ? !!precomputedPositions?.[String(nextTriadIndex)] : false
    });
  }

  // Check if next triad is diminished (contains 7th scale degree)
  const seventhDegreeNote = getScaleDegreeNote(root, scaleType, 7);
  const isDiminishedTriad = nextNotes.some(note =>
    note === seventhDegreeNote || areEnharmonic(note, seventhDegreeNote)
  );

  // Determine max span: 5 for diminished, 3 for normal triads
  const maxSpan = isDiminishedTriad ? 5 : 4;

  // STEP 2: Check if we've reached an absolute limit (fret 0 for descending, fret 18 for ascending)
  const hasReachedAbsoluteLimit = hasReachedLimit(currentPosition, direction, bounds);

  // STEP 3: Try to find positions on current string set first
  // If we have precomputed positions, filter from those. Otherwise, search the fretboard.
  let positionsOnCurrentSet = [];

  if (hasPrecomputed) {
    // Filter precomputed positions to only those on the current string set
    const currentStringSetSet = new Set(currentStringSet);
    positionsOnCurrentSet = precomputedPositions[String(nextTriadIndex)].allPositions.filter(pos => {
      const posStrings = new Set(pos.map(p => p.string));
      // Check if all strings in position are in current string set
      return [...posStrings].every(s => currentStringSetSet.has(s));
    });

    // Check if user's desired position exists
    const desiredFrets = [14, 12, 12];
    const hasDesiredPosition = positionsOnCurrentSet.some(pos => {
      const posFrets = pos.map(p => p.fret).sort((a, b) => a - b);
      const desiredFretsSorted = [...desiredFrets].sort((a, b) => a - b);
      return JSON.stringify(posFrets) === JSON.stringify(desiredFretsSorted);
    });

    console.log('🔍 Filtered precomputed positions for current string set:', {
      stringSet: JSON.stringify(currentStringSet),
      totalPrecomputed: precomputedPositions[String(nextTriadIndex)].allPositions.length,
      onCurrentStringSet: positionsOnCurrentSet.length,
      hasDesiredPosition_14_12_12: hasDesiredPosition,
      allPositionsOnThisSet: positionsOnCurrentSet.map(pos => ({
        position: pos.map(p => `${p.string}:${p.fret}:${p.note}`),
        frets: pos.map(p => p.fret).sort((a, b) => a - b),
        fretsRaw: pos.map(p => p.fret)
      }))
    });
  } else {
    // Fallback to searching the fretboard
    positionsOnCurrentSet = findChordPositions(
      nextNotes,
      currentStringSet,
      fretboard,
      { minFret: 0, maxFret: 17 } // Full fretboard - let area filtering handle the restriction
    );
  }

  console.log('🔍 Searching for next triad on CURRENT string set:', {
    stringSet: JSON.stringify(currentStringSet),
    notes: nextNotes,
    totalPositionsFound: positionsOnCurrentSet.length,
    initialPosition: initialPosition?.positions ? initialPosition.positions.map(p => `${p.string}:${p.fret}:${p.note}`) : 'N/A',
    initialFrets: initialPosition?.positions ? initialPosition.positions.map(p => p.fret).sort((a, b) => a - b) : 'N/A',
    allPositions: positionsOnCurrentSet.map(pos => {
      const frets = pos.map(p => p.fret).sort((a, b) => a - b);
      return {
        position: pos.map(p => `${p.string}:${p.fret}:${p.note}`),
        frets: frets,
        fretsRaw: pos.map(p => p.fret),
        avgFret: calculateAverageFret(pos).toFixed(2)
      };
    })
  });

  const playablePositions = filterByFretSpan(positionsOnCurrentSet, maxSpan, isDiminishedTriad);

  console.log('🎯 After span filtering on current string set:', {
    totalFound: positionsOnCurrentSet.length,
    afterSpanFilter: playablePositions.length,
    maxSpan,
    isDiminishedTriad
  });

  // STEP 4: Filter positions by direction - only keep positions that move in the correct direction
  // If no positions found in correct direction, we MUST switch string sets
  const validDirectionPositions = filterByDirection(playablePositions, currentPosition, direction);

  console.log('🔍 Direction filtering on current string set:', {
    totalAfterSpan: playablePositions.length,
    afterDirectionFilter: validDirectionPositions.length,
    direction,
    currentPosition: currentPosition.map(p => `${p.string}:${p.fret}:${p.note}`),
    currentAvgFret: calculateAverageFret(currentPosition).toFixed(2)
  });

  // STEP 5: If we found valid positions in the correct direction AND we're not at absolute limit, use them
  if (validDirectionPositions.length > 0 && !hasReachedAbsoluteLimit) {
    // Don't apply area filtering again - already done above
    const bestPosition = chooseBestPosition(validDirectionPositions, currentPosition, null);
    if (bestPosition) {
      console.log('✅ Found position on current string set:', {
        positions: bestPosition.map(p => `${p.string}:${p.fret}:${p.note}`),
        stringSet: JSON.stringify(currentStringSet),
        direction,
        totalFound: playablePositions.length,
        validDirection: validDirectionPositions.length
      });
      return {
        positions: bestPosition,
        stringSet: currentStringSet,
        degrees: nextDegrees,
        notes: nextNotes
      };
    } else {
      console.warn('⚠️ chooseBestPosition returned null even though we have validDirectionPositions:', {
        validDirectionPositions: validDirectionPositions.length,
        positions: validDirectionPositions.map(pos => pos.map(p => `${p.string}:${p.fret}:${p.note}`))
      });
    }
  } else {
    console.warn('⚠️ No valid positions after filtering:', {
      hasReachedAbsoluteLimit,
      validDirectionPositionsCount: validDirectionPositions.length,
      playablePositionsCount: playablePositions.length
    });
  }

  // STEP 6: No valid positions found on current string set (in correct direction) OR at absolute limit
  // This means we've reached a limit zone - switch string sets
  const currentNotes = buildTriadFromDegrees(currentDegrees, root, scaleType);
  const numVoices = currentNotes.length;
  const allStringSets = getStringSetsForVoices(numVoices);

  console.log('🔴 LIMIT ZONE - Switching string sets', {
    reason: hasReachedAbsoluteLimit ? 'absolute limit (fret 0/18)' : (validDirectionPositions.length === 0 ? 'no valid positions in correct direction' : 'no valid positions on current string set'),
    currentStringSet: JSON.stringify(currentStringSet),
    currentPosition: currentPosition.map(p => `${p.string}:${p.fret}:${p.note}`),
    direction,
    foundPositions: playablePositions.length,
    validDirectionPositions: validDirectionPositions.length,
    allStringSets: allStringSets.map(s => JSON.stringify(s))
  });

  const nextStringSet = getNextStringSet(currentStringSet, direction, allStringSets);
  console.log('🟢 Next string set:', JSON.stringify(nextStringSet));

  // If we can't switch (already at last string set), loop back to initial position if descending
  if (!nextStringSet) {
    if (direction === 'descending' && initialPosition) {
      console.log('🔄 Looping back to initial position');
      return {
        positions: initialPosition.positions,
        stringSet: initialPosition.stringSet,
        degrees: initialPosition.degrees,
        notes: initialPosition.notes
      };
    }
    console.log('❌ Cannot switch - no next string set available');
    return null;
  }

  // Find current triad on the new string set, preserving voice-to-string mapping
  console.log('🔍 Finding current triad on new string set...');
  const currentTriadOnNewSet = findCurrentTriadOnStringSet(
    currentPosition,
    currentDegrees,
    currentStringSet,
    nextStringSet,
    config,
    fretboard,
    direction
  );

  // If we can't find current triad on new string set, return null
  if (!currentTriadOnNewSet) {
    console.log('❌ Cannot find current triad on new string set', {
      currentNotes,
      currentDegrees,
      nextStringSet: JSON.stringify(nextStringSet)
    });
    return null;
  }

  console.log('✅ Found current triad on new string set:', {
    positions: currentTriadOnNewSet.positions.map(p => `${p.string}:${p.fret}:${p.note}`),
    stringSet: JSON.stringify(currentTriadOnNewSet.stringSet)
  });

  // Apply cycle rules to get the next triad from this new position
  const nextDegreesFromNewSet = getNextTriadDegrees(currentDegrees, cycle);
  const nextNotesFromNewSet = buildTriadFromDegrees(nextDegreesFromNewSet, root, scaleType);

  // Find positions for the next triad on the new string set
  // If we have precomputed positions, filter from those. Otherwise, search the fretboard.
  let nextPositionsOnNewSet = [];

  const nextTriadIndexOnNewSet = findTriadIndex(nextDegreesFromNewSet, allTriadsInCycle);
  const hasPrecomputedForNewSet = precomputedPositions && nextTriadIndexOnNewSet >= 0 && precomputedPositions[String(nextTriadIndexOnNewSet)] && precomputedPositions[String(nextTriadIndexOnNewSet)].allPositions.length > 0;

  if (hasPrecomputedForNewSet) {
    // Filter precomputed positions to only those on the new string set
    const newStringSetSet = new Set(nextStringSet);
    nextPositionsOnNewSet = precomputedPositions[String(nextTriadIndexOnNewSet)].allPositions.filter(pos => {
      const posStrings = new Set(pos.map(p => p.string));
      // Check if all strings in position are in new string set
      return [...posStrings].every(s => newStringSetSet.has(s));
    });
    console.log('✅ Using precomputed positions for next triad on new string set:', {
      index: nextTriadIndexOnNewSet,
      stringSet: JSON.stringify(nextStringSet),
      totalPrecomputed: precomputedPositions[String(nextTriadIndexOnNewSet)].allPositions.length,
      onNewStringSet: nextPositionsOnNewSet.length
    });
  } else {
    // Fallback to searching the fretboard
    nextPositionsOnNewSet = findChordPositions(
      nextNotesFromNewSet,
      nextStringSet,
      fretboard,
      { minFret: 0, maxFret: 17 } // Full fretboard - let area filtering handle the restriction
    );
  }

  console.log('🔍 Searching for next triad on new string set:', {
    stringSet: JSON.stringify(nextStringSet),
    notes: nextNotesFromNewSet,
    totalPositionsFound: nextPositionsOnNewSet.length,
    initialPosition: initialPosition?.positions ? initialPosition.positions.map(p => `${p.string}:${p.fret}:${p.note}`) : 'N/A',
    initialFrets: initialPosition?.positions ? initialPosition.positions.map(p => p.fret).sort((a, b) => a - b) : 'N/A',
    allPositions: nextPositionsOnNewSet.map(pos => ({
      position: pos.map(p => `${p.string}:${p.fret}:${p.note}`),
      frets: pos.map(p => p.fret).sort((a, b) => a - b),
      avgFret: calculateAverageFret(pos).toFixed(2)
    }))
  });

  // Check if next triad is diminished for span limit
  const nextSeventhDegreeNote = getScaleDegreeNote(root, scaleType, 7);
  const nextIsDiminishedTriad = nextNotesFromNewSet.some(note =>
    note === nextSeventhDegreeNote || areEnharmonic(note, nextSeventhDegreeNote)
  );
  const nextMaxSpan = nextIsDiminishedTriad ? 5 : 4;

  const playableNextPositions = filterByFretSpan(nextPositionsOnNewSet, nextMaxSpan, nextIsDiminishedTriad);

  console.log('🔍 After span filtering:', {
    totalPositions: nextPositionsOnNewSet.length,
    afterSpanFilter: playableNextPositions.length,
    maxSpan: nextMaxSpan,
    isDiminished: nextIsDiminishedTriad,
    filteredPositions: playableNextPositions.map(pos => ({
      position: pos.map(p => `${p.string}:${p.fret}:${p.note}`),
      avgFret: calculateAverageFret(pos).toFixed(2)
    }))
  });

  // STEP 7: On new string set, we DON'T filter by direction
  // Why? Because we've already moved to a lower-pitched (descending) or higher-pitched (ascending) string set
  // Any position on the new string set is valid - we just pick the best one closest to the current triad
  // This allows the progression to continue naturally on the new string set

  console.log('🔍 Positions on new string set (no direction filter - string set change already handles direction):', {
    stringSet: JSON.stringify(nextStringSet),
    totalPlayable: playableNextPositions.length,
    positions: playableNextPositions.map(pos => ({
      position: pos.map(p => `${p.string}:${p.fret}:${p.note}`),
      avgFret: calculateAverageFret(pos).toFixed(2)
    }))
  });

  // Choose best position from playable positions on new string set
  if (playableNextPositions.length > 0) {
    const bestPosition = chooseBestPosition(playableNextPositions, currentTriadOnNewSet.positions, null);
    if (bestPosition) {
      console.log('✅ Found position on new string set:', {
        positions: bestPosition.map(p => `${p.string}:${p.fret}:${p.note}`),
        stringSet: JSON.stringify(nextStringSet)
      });
      return {
        positions: bestPosition,
        stringSet: nextStringSet,
        degrees: nextDegreesFromNewSet,
        notes: nextNotesFromNewSet
      };
    }
  } else {
    console.warn('⚠️ No playable positions on new string set:', {
      stringSet: JSON.stringify(nextStringSet),
      totalPositions: nextPositionsOnNewSet.length,
      afterSpanFilter: playableNextPositions.length
    });
  }

  // Can't find next triad on new string set
  return null;
}

/**
 * Generate sequence of chord positions
 * @param {Object} initialPosition - Starting position
 * @param {Array} initialDegrees - Starting scale degrees
 * @param {Array} sequence - Array of { cycle, steps }
 * @param {Object} config - Configuration
 * @param {Object} state - Fretboard state
 * @returns {Array} - Array of chord positions
 */
export function generateChordSequence(initialPosition, initialDegrees, sequence, config, state) {
  const positions = [];
  let currentPosition = initialPosition;
  let currentDegrees = initialDegrees;
  let currentState = { ...state };

  for (const block of sequence) {
    const { cycle, steps } = block;

    for (let i = 0; i < steps; i++) {
      const nextPosition = getNextChordPosition(
        currentPosition,
        currentDegrees,
        cycle,
        config,
        currentState
      );

      if (!nextPosition) {
        // Can't continue - return what we have
        return positions;
      }

      positions.push(nextPosition);

      // Update for next iteration
      currentPosition = nextPosition.positions;
      currentDegrees = nextPosition.degrees;
      currentState.currentStringSet = nextPosition.stringSet;
    }
  }

  return positions;
}

