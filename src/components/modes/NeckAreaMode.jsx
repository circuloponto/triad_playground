import { useEffect, useState, useCallback } from 'react';
import String from '../string.jsx';
import '../fretboard.css';
import { useFretboardBase, CYCLES, getNextTriadDegrees, buildTriadFromDegrees, getScaleNotes, areEnharmonic, formatNotes, getScaleDegreeNote } from '../../hooks/useFretboardBase';
import { useGuitarSound } from '../../hooks/useGuitarSound';

export default function NeckAreaMode({ config, cycle, direction, onPositionChange }) {
  const {
    currentPosition,
    setCurrentPosition,
    currentDegrees,
    setCurrentDegrees,
    currentStringSet,
    setCurrentStringSet,
    positionHistory,
    setPositionHistory,
    historyIndex,
    setHistoryIndex,
    allTriadsInCycle,
    isSelectingInitial,
    setIsSelectingInitial,
    initialPosition,
    setInitialPosition,
    currentTriadName,
    nextTriadName,
    goToPrevious,
    reset: baseReset,
    FRETBOARD_DATA
  } = useFretboardBase({ config, cycle, direction, onPositionChange });

  // Audio
  const { playNote, playTriad, playSequence, stopAll, isPlaying, isLoaded, currentPlayingIndex } = useGuitarSound();

  // Neck Area specific state
  const [neckArea, setNeckArea] = useState(null);
  const [isDrawingArea, setIsDrawingArea] = useState(false);
  const [drawStart, setDrawStart] = useState(null);
  const [areaHighlightedPositions, setAreaHighlightedPositions] = useState([]);
  const [neckAreaNotesArray, setNeckAreaNotesArray] = useState([]);
  const [neckAreaFretsArray, setNeckAreaFretsArray] = useState([]);
  const [isSelectingNeckAreaTriad, setIsSelectingNeckAreaTriad] = useState(false);
  const [neckAreaSelectedPositions, setNeckAreaSelectedPositions] = useState([]);

  // Update highlighted positions when neck area changes
  useEffect(() => {
    if (!neckArea || !config) return;
    
    const scaleNotes = getScaleNotes(config.root, config.scaleType);
    const scaleNotesSet = new Set(scaleNotes);
    
    const positions = [];
    const notesArray = [];
    const fretsArray = [];
    
    for (let stringIndex = neckArea.minString; stringIndex <= neckArea.maxString; stringIndex++) {
      const notesRow = [];
      const fretsRow = [];
      
      for (let fret = neckArea.minFret; fret <= neckArea.maxFret; fret++) {
        const note = FRETBOARD_DATA[stringIndex]?.[fret];
        
        if (note && scaleNotesSet.has(note)) {
          positions.push({ string: stringIndex, fret, note });
          notesRow.push(note);
          fretsRow.push(fret);
        } else {
          notesRow.push('x');
          fretsRow.push('x');
        }
      }
      
      notesArray.push(notesRow);
      fretsArray.push(fretsRow);
    }
    
    setAreaHighlightedPositions(positions);
    setNeckAreaNotesArray(notesArray);
    setNeckAreaFretsArray(fretsArray);
    
    if (!isDrawingArea && notesArray.length > 0) {
      setIsSelectingNeckAreaTriad(true);
    }
  }, [neckArea, config, isDrawingArea, FRETBOARD_DATA]);

  // Find all possible triads within the neck area for given notes
  const findTriadsInNeckArea = useCallback((triadNotes, stringSet) => {
    if (!neckArea || neckAreaNotesArray.length === 0) return [];
    
    const results = [];
    const [str1, str2, str3] = stringSet;
    
    // Check if string set is within neck area
    const stringsInArea = [str1, str2, str3].every(s => 
      s >= neckArea.minString && s <= neckArea.maxString
    );
    if (!stringsInArea) return [];
    
    // Find positions for each note on each string
    const findNoteOnString = (stringNum) => {
      const positions = [];
      for (let fret = neckArea.minFret; fret <= neckArea.maxFret; fret++) {
        const note = FRETBOARD_DATA[stringNum]?.[fret];
        if (note && triadNotes.some(n => n === note || areEnharmonic(n, note))) {
          positions.push({ string: stringNum, fret, note });
        }
      }
      return positions;
    };
    
    const str1Positions = findNoteOnString(str1);
    const str2Positions = findNoteOnString(str2);
    const str3Positions = findNoteOnString(str3);
    
    // Try all combinations
    for (const pos1 of str1Positions) {
      for (const pos2 of str2Positions) {
        for (const pos3 of str3Positions) {
          const usedNotes = [pos1.note, pos2.note, pos3.note];
          const uniqueNotes = new Set(usedNotes.map(n => {
            for (const tn of triadNotes) {
              if (n === tn || areEnharmonic(n, tn)) return tn;
            }
            return n;
          }));
          
          if (uniqueNotes.size !== 3) continue;
          
          // Check fret span
          const frets = [pos1.fret, pos2.fret, pos3.fret];
          const minFret = Math.min(...frets);
          const maxFret = Math.max(...frets);
          
          // Check if diminished
          const seventhDegreeNote = getScaleDegreeNote(config.root, config.scaleType, 7);
          const isDiminished = triadNotes.some(n => 
            n === seventhDegreeNote || areEnharmonic(n, seventhDegreeNote)
          );
          const maxSpan = isDiminished ? 5 : 4;
          
          if (maxFret - minFret > maxSpan) continue;
          
          const positions = [pos1, pos2, pos3].sort((a, b) => b.string - a.string);
          const avgFret = frets.reduce((a, b) => a + b, 0) / 3;
          
          results.push({
            positions,
            notes: usedNotes,
            frets,
            avgFret
          });
        }
      }
    }
    
    return results;
  }, [neckArea, neckAreaNotesArray, config, FRETBOARD_DATA]);

  // Get all string sets that fit within the neck area
  const getStringSetsInNeckArea = useCallback(() => {
    if (!neckArea) return [];
    
    const allStringSets = [[2, 1, 0], [3, 2, 1], [4, 3, 2], [5, 4, 3]];
    return allStringSets.filter(set => 
      set.every(s => s >= neckArea.minString && s <= neckArea.maxString)
    );
  }, [neckArea]);

  // Find the best next triad position given current state (pure computation)
  const findNextPosition = useCallback((currentPos, currentStrSet, nextNotes, nextDegrees) => {
    const stringSetsInArea = getStringSetsInNeckArea();
    const currentAvgFret = currentPos.reduce((sum, p) => sum + p.fret, 0) / currentPos.length;

    // 1. Try current string set with direction filter
    let triadsOnCurrentSet = findTriadsInNeckArea(nextNotes, currentStrSet);
    if (direction === 'descending') {
      triadsOnCurrentSet = triadsOnCurrentSet.filter(t => t.avgFret < currentAvgFret);
    } else {
      triadsOnCurrentSet = triadsOnCurrentSet.filter(t => t.avgFret > currentAvgFret);
    }
    if (triadsOnCurrentSet.length > 0) {
      const best = triadsOnCurrentSet.reduce((a, b) =>
        Math.abs(a.avgFret - currentAvgFret) <= Math.abs(b.avgFret - currentAvgFret) ? a : b
      );
      return { positions: best.positions, stringSet: currentStrSet, degrees: nextDegrees, notes: nextNotes };
    }

    // 2. Try other string sets in direction
    const currentSetIndex = stringSetsInArea.findIndex(set =>
      JSON.stringify(set) === JSON.stringify(currentStrSet)
    );
    let stringSetsToSearch;
    if (direction === 'descending') {
      stringSetsToSearch = stringSetsInArea.slice(currentSetIndex + 1);
    } else {
      stringSetsToSearch = stringSetsInArea.slice(0, currentSetIndex).reverse();
    }
    for (const stringSet of stringSetsToSearch) {
      const triads = findTriadsInNeckArea(nextNotes, stringSet);
      if (triads.length > 0) {
        const best = triads.reduce((a, b) =>
          Math.abs(a.avgFret - currentAvgFret) <= Math.abs(b.avgFret - currentAvgFret) ? a : b
        );
        return { positions: best.positions, stringSet, degrees: nextDegrees, notes: nextNotes };
      }
    }

    // 3. Fallback: all string sets without direction filter
    for (const stringSet of stringSetsInArea) {
      const triads = findTriadsInNeckArea(nextNotes, stringSet);
      if (triads.length > 0) {
        const best = triads.reduce((a, b) =>
          Math.abs(a.avgFret - currentAvgFret) <= Math.abs(b.avgFret - currentAvgFret) ? a : b
        );
        return { positions: best.positions, stringSet, degrees: nextDegrees, notes: nextNotes };
      }
    }

    return null;
  }, [direction, findTriadsInNeckArea, getStringSetsInNeckArea]);

  // Precompute the full cycle path from an initial position
  const computeFullCyclePath = useCallback((initialPos) => {
    if (!cycle || !CYCLES[cycle]) return [initialPos];

    const cycleDef = CYCLES[cycle];
    const path = [initialPos];
    let current = initialPos;
    const maxSteps = allTriadsInCycle.length;

    for (let step = 0; step < maxSteps; step++) {
      const nextDegrees = getNextTriadDegrees(current.degrees, cycleDef);

      // Cycle complete: next degrees match initial degrees
      if (JSON.stringify([...nextDegrees].sort()) === JSON.stringify([...initialPos.degrees].sort())) {
        break;
      }

      const nextNotes = buildTriadFromDegrees(nextDegrees, config.root, config.scaleType);
      const nextPos = findNextPosition(current.positions, current.stringSet, nextNotes, nextDegrees);

      if (!nextPos) break;

      path.push(nextPos);
      current = nextPos;
    }

    return path;
  }, [cycle, config, allTriadsInCycle, findNextPosition]);

  // Area drawing handlers
  const handleAreaMouseDown = useCallback((stringIndex, fret) => {
    if (neckArea) return;
    setIsDrawingArea(true);
    setDrawStart({ string: stringIndex, fret });
    setNeckArea({
      minString: stringIndex,
      maxString: stringIndex,
      minFret: fret,
      maxFret: fret
    });
  }, [neckArea]);

  const handleAreaMouseMove = useCallback((stringIndex, fret) => {
    if (!isDrawingArea || !drawStart) return;
    
    setNeckArea({
      minString: Math.min(drawStart.string, stringIndex),
      maxString: Math.max(drawStart.string, stringIndex),
      minFret: Math.min(drawStart.fret, fret),
      maxFret: Math.max(drawStart.fret, fret)
    });
  }, [isDrawingArea, drawStart]);

  const handleAreaMouseUp = useCallback(() => {
    if (!isDrawingArea) return;
    setIsDrawingArea(false);
  }, [isDrawingArea]);

  // Handle triad selection in neck area
  const handleNeckAreaTriadClick = useCallback((stringIndex, fret, note) => {
    if (!isSelectingNeckAreaTriad) return;
    
    const isInArea = areaHighlightedPositions.some(p => 
      p.string === stringIndex && p.fret === fret
    );
    if (!isInArea) return;
    
    const position = { string: stringIndex, fret, note };
    const existingIndex = neckAreaSelectedPositions.findIndex(
      p => p.string === stringIndex && p.fret === fret
    );
    
    if (existingIndex >= 0) {
      setNeckAreaSelectedPositions(neckAreaSelectedPositions.filter((_, i) => i !== existingIndex));
    } else if (neckAreaSelectedPositions.length < 3) {
      const newSelected = [...neckAreaSelectedPositions, position];
      setNeckAreaSelectedPositions(newSelected);
      
      // Check if we have a valid triad
      if (newSelected.length === 3) {
        const selectedNotes = newSelected.map(p => p.note);
        
        const matchingTriad = allTriadsInCycle.find(triad => {
          return triad.notes.every(tn => 
            selectedNotes.some(sn => sn === tn || areEnharmonic(sn, tn))
          );
        });
        
        if (matchingTriad) {
          const strings = newSelected.map(p => p.string).sort((a, b) => b - a);
          const initialPos = {
            positions: newSelected,
            stringSet: strings,
            degrees: matchingTriad.degrees,
            notes: matchingTriad.notes
          };

          // Precompute the full cycle path
          const fullPath = computeFullCyclePath(initialPos);

          setCurrentPosition(newSelected);
          setCurrentDegrees(matchingTriad.degrees);
          setCurrentStringSet(strings);
          setInitialPosition(initialPos);
          setPositionHistory(fullPath);
          setHistoryIndex(0);
          setIsSelectingNeckAreaTriad(false);
          setIsSelectingInitial(false);
          setNeckAreaSelectedPositions([]);

          if (onPositionChange) {
            onPositionChange({ canGoNext: true, canGoPrevious: true });
          }
        } else {
          setNeckAreaSelectedPositions(newSelected.slice(0, 2));
        }
      }
    }
  }, [isSelectingNeckAreaTriad, areaHighlightedPositions, neckAreaSelectedPositions, allTriadsInCycle, onPositionChange, setCurrentPosition, setCurrentDegrees, setCurrentStringSet, setInitialPosition, setPositionHistory, setHistoryIndex, setIsSelectingInitial, computeFullCyclePath]);

  // Fret interaction handler
  const handleFretInteraction = useCallback((stringIndex, fret, note, eventType) => {
    if (isSelectingNeckAreaTriad) {
      if (eventType === 'click') {
        playNote(stringIndex, fret);
        handleNeckAreaTriadClick(stringIndex, fret, note);
      }
      return;
    }

    if (!neckArea && !isDrawingArea) {
      if (eventType === 'mousedown') {
        handleAreaMouseDown(stringIndex, fret);
      }
    } else if (isDrawingArea) {
      if (eventType === 'mousemove') {
        handleAreaMouseMove(stringIndex, fret);
      } else if (eventType === 'mouseup') {
        handleAreaMouseUp();
      }
    }
  }, [isSelectingNeckAreaTriad, neckArea, isDrawingArea, handleNeckAreaTriadClick, handleAreaMouseDown, handleAreaMouseMove, handleAreaMouseUp, playNote]);

  // Navigate through precomputed cycle path (loops)
  const goToNext = useCallback(() => {
    if (positionHistory.length <= 1) return;
    const newIndex = (historyIndex + 1) % positionHistory.length;
    const nextPos = positionHistory[newIndex];
    setCurrentPosition(nextPos.positions);
    setCurrentDegrees(nextPos.degrees);
    setCurrentStringSet(nextPos.stringSet);
    setHistoryIndex(newIndex);
    playTriad(nextPos.positions);
  }, [positionHistory, historyIndex, setCurrentPosition, setCurrentDegrees, setCurrentStringSet, setHistoryIndex, playTriad]);

  const customGoToPrevious = useCallback(() => {
    if (positionHistory.length <= 1) return;
    const newIndex = (historyIndex - 1 + positionHistory.length) % positionHistory.length;
    const prevPos = positionHistory[newIndex];
    setCurrentPosition(prevPos.positions);
    setCurrentDegrees(prevPos.degrees);
    setCurrentStringSet(prevPos.stringSet);
    setHistoryIndex(newIndex);
    playTriad(prevPos.positions);
  }, [positionHistory, historyIndex, setCurrentPosition, setCurrentDegrees, setCurrentStringSet, setHistoryIndex, playTriad]);

  // Custom reset that also clears neck area
  const reset = useCallback(() => {
    stopAll();
    baseReset();
    setNeckArea(null);
    setAreaHighlightedPositions([]);
    setIsDrawingArea(false);
    setDrawStart(null);
    setNeckAreaNotesArray([]);
    setNeckAreaFretsArray([]);
    setIsSelectingNeckAreaTriad(false);
    setNeckAreaSelectedPositions([]);
  }, [baseReset, stopAll]);

  // Register navigation handlers
  useEffect(() => {
    if (onPositionChange) {
      onPositionChange({
        onNext: goToNext,
        onPrevious: customGoToPrevious,
        onReset: reset,
        canGoNext: !isSelectingInitial && !isSelectingNeckAreaTriad && positionHistory.length > 1,
        canGoPrevious: !isSelectingInitial && !isSelectingNeckAreaTriad && positionHistory.length > 1
      });
    }
  }, [goToNext, customGoToPrevious, reset, isSelectingInitial, isSelectingNeckAreaTriad, positionHistory, onPositionChange]);

  return (
    <div>
      {/* Draw selection area */}
      {!neckArea && (
        <div className="selection-toast neck-area-toast">
          <div className="selection-toast-content">
            <div className="selection-toast-title">Select Neck Area</div>
            <div className="selection-toast-message">
              Click and drag to draw a rectangle on the fretboard
            </div>
          </div>
        </div>
      )}
      
      {/* Triad selection */}
      {neckArea && isSelectingNeckAreaTriad && (
        <div className="selection-toast neck-area-toast">
          <div className="selection-toast-content">
            <div className="selection-toast-title">Select Initial Triad</div>
            <div className="selection-toast-message">
              Click 3 highlighted notes to form a triad
            </div>
            <div className="neck-area-info">
              <div>Area: Strings {neckArea.minString}-{neckArea.maxString}, Frets {neckArea.minFret}-{neckArea.maxFret}</div>
              <div>Scale notes: {areaHighlightedPositions.length}</div>
            </div>
            <div className="selection-progress">
              <div className="selection-progress-bar">
                <div 
                  className="selection-progress-fill" 
                  style={{ width: `${(neckAreaSelectedPositions.length / 3) * 100}%` }}
                ></div>
              </div>
              <div className="selection-count">
                {neckAreaSelectedPositions.length} / 3 selected
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* Active progression */}
      {neckArea && !isSelectingNeckAreaTriad && currentPosition && (
        <div className="selection-toast neck-area-toast active">
          <div className="selection-toast-content">
            <div className="selection-toast-title">Neck Area Mode</div>
            <div className="neck-area-info">
              <div>Current: {currentTriadName}</div>
              <div>Next: {nextTriadName}</div>
              <div>String Set: [{currentStringSet.join(', ')}]</div>
              <div>Position {(isPlaying && currentPlayingIndex >= 0 ? currentPlayingIndex : historyIndex) + 1} of {positionHistory.length}</div>
            </div>
            {positionHistory.length > 1 && (
              <button
                className={`play-all-btn${isPlaying ? ' playing' : ''}`}
                onClick={isPlaying ? stopAll : () => playSequence(positionHistory)}
                disabled={!isLoaded}
              >
                {isPlaying ? 'Stop' : 'Play All'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Cycle preview */}
      {allTriadsInCycle.length > 0 && (
        <div className="cycle-preview">
          <div className="cycle-preview-title">Cycle Preview:</div>
          <div className="cycle-triads">
            {allTriadsInCycle.map((triad, index) => {
              const isCurrent = currentDegrees && 
                JSON.stringify([...triad.degrees].sort()) === JSON.stringify([...currentDegrees].sort());
              return (
                <div key={index} className={`cycle-triad ${isCurrent ? 'current' : ''}`}>
                  <div className="cycle-triad-name">{triad.name}</div>
                  <div className="cycle-triad-degrees">[{triad.degrees.join(', ')}]</div>
                  <div className="cycle-triad-notes">{formatNotes(triad.notes)}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div
        className="fretboard neck-area-mode"
        onMouseUp={handleAreaMouseUp}
        onMouseLeave={handleAreaMouseUp}
      >
        {FRETBOARD_DATA.map((string, index) => (
          <String
            key={index}
            string={string}
            index={index}
            highlightedPositions={
              isPlaying && currentPlayingIndex >= 0 && positionHistory[currentPlayingIndex]
                ? positionHistory[currentPlayingIndex].positions
                : (currentPosition || [])
            }
            selectedPositions={neckAreaSelectedPositions}
            areaHighlightedPositions={areaHighlightedPositions}
            neckArea={neckArea}
            suggestedTriads={[]}
            onFretClick={() => {}}
            onFretInteraction={handleFretInteraction}
            approachMode="neckArea"
            isSelectingNeckAreaTriad={isSelectingNeckAreaTriad}
            isSelectingSuggestion={false}
          />
        ))}
      </div>
    </div>
  );
}

