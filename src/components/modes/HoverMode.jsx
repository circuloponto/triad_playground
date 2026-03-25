import { useEffect, useState, useCallback, useRef } from 'react';
import String from '../string.jsx';
import '../fretboard.css';
import { useFretboardBase, CYCLES, getNextTriadDegrees, buildTriadFromDegrees, getScaleDegreeNote, areEnharmonic, formatNotes } from '../../hooks/useFretboardBase';
import { useGuitarSound } from '../../hooks/useGuitarSound';

export default function HoverMode({ config, cycle, direction, onPositionChange }) {
  const {
    highlightedPositions,
    selectedPositions,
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
    currentTriadName,
    nextTriadName,
    handleFretClick,
    goToPrevious,
    reset,
    FRETBOARD_DATA
  } = useFretboardBase({ config, cycle, direction, onPositionChange });

  // Audio
  const { playNote, playTriad, playSequence, stopAll, isPlaying, isLoaded, currentPlayingIndex } = useGuitarSound();

  // Suggestions specific state
  const [suggestedTriads, setSuggestedTriads] = useState([]);
  const [isSelectingSuggestion, setIsSelectingSuggestion] = useState(false);
  const [isCycleComplete, setIsCycleComplete] = useState(false);

  // Hover state
  const [hoveredTriad, setHoveredTriad] = useState(null);
  const hoveredTriadRef = useRef(null);

  // Reset suggestions-specific state when cycle or config changes
  useEffect(() => {
    setIsCycleComplete(false);
    setSuggestedTriads([]);
    setIsSelectingSuggestion(false);
    setHoveredTriad(null);
    hoveredTriadRef.current = null;
  }, [config, cycle]);

  // Find all valid triad positions for given notes on given string sets
  const findTriadPositions = useCallback((nextNotes, nextDegrees, stringSetsToSearch, currentAvgFret, applyDirectionFilter) => {
    const seventhDegreeNote = getScaleDegreeNote(config.root, config.scaleType, 7);
    const isDiminished = nextNotes.some(note =>
      note === seventhDegreeNote || areEnharmonic(note, seventhDegreeNote)
    );
    const maxSpan = isDiminished ? 5 : 4;
    const results = [];

    for (const stringSet of stringSetsToSearch) {
      const [str1, str2, str3] = stringSet;
      const isCurrentSet = JSON.stringify(stringSet) === JSON.stringify(currentStringSet);

      const findNotePositions = (stringNum) => {
        const positions = [];
        for (let fret = 0; fret < 18; fret++) {
          const note = FRETBOARD_DATA[stringNum]?.[fret];
          if (note && nextNotes.some(n => n === note || areEnharmonic(n, note))) {
            positions.push({ string: stringNum, fret, note });
          }
        }
        return positions;
      };

      const str1Positions = findNotePositions(str1);
      const str2Positions = findNotePositions(str2);
      const str3Positions = findNotePositions(str3);

      for (const pos1 of str1Positions) {
        for (const pos2 of str2Positions) {
          for (const pos3 of str3Positions) {
            const usedNotes = [pos1.note, pos2.note, pos3.note];
            const uniqueNotes = new Set(usedNotes.map(n => {
              for (const tn of nextNotes) {
                if (n === tn || areEnharmonic(n, tn)) return tn;
              }
              return n;
            }));

            if (uniqueNotes.size !== 3) continue;

            const frets = [pos1.fret, pos2.fret, pos3.fret];
            const minFret = Math.min(...frets);
            const maxFret = Math.max(...frets);
            const span = maxFret - minFret;

            if (span > maxSpan) continue;

            const avgFret = (pos1.fret + pos2.fret + pos3.fret) / 3;

            if (applyDirectionFilter && isCurrentSet) {
              if (direction === 'descending' && avgFret >= currentAvgFret) continue;
              if (direction === 'ascending' && avgFret <= currentAvgFret) continue;
            }

            const positions = [pos1, pos2, pos3].sort((a, b) => b.string - a.string);

            results.push({
              positions,
              stringSet,
              avgFret,
              colorIndex: 0,
              degrees: nextDegrees,
              notes: nextNotes,
              isCurrentSet
            });
          }
        }
      }
    }

    return results;
  }, [config, currentStringSet, direction, FRETBOARD_DATA]);

  // Calculate suggestions
  const calculateSuggestions = useCallback(() => {
    if (!currentPosition || !currentDegrees || !config || !cycle || !CYCLES[cycle]) {
      return [];
    }

    const nextDegrees = getNextTriadDegrees(currentDegrees, CYCLES[cycle]);
    const nextNotes = buildTriadFromDegrees(nextDegrees, config.root, config.scaleType);

    const allStringSets = [[2, 1, 0], [3, 2, 1], [4, 3, 2], [5, 4, 3]];

    const currentSetIndex = allStringSets.findIndex(set =>
      JSON.stringify(set) === JSON.stringify(currentStringSet)
    );

    let stringSetsToSearch;
    if (direction === 'descending') {
      stringSetsToSearch = allStringSets.slice(currentSetIndex);
    } else {
      stringSetsToSearch = allStringSets.slice(0, currentSetIndex + 1).reverse();
    }

    const currentAvgFret = currentPosition.reduce((sum, p) => sum + p.fret, 0) / currentPosition.length;

    let suggestions = findTriadPositions(nextNotes, nextDegrees, stringSetsToSearch, currentAvgFret, true);

    if (suggestions.length === 0) {
      suggestions = findTriadPositions(nextNotes, nextDegrees, allStringSets, currentAvgFret, false);
    }

    // Filter to nearby positions (within 5 frets of current position)
    const maxFretDistance = 3;
    let nearby = suggestions.filter(s => Math.abs(s.avgFret - currentAvgFret) <= maxFretDistance);
    if (nearby.length === 0 && suggestions.length > 0) {
      // Fallback: keep the 3 closest if nothing is within range
      suggestions.sort((a, b) => Math.abs(a.avgFret - currentAvgFret) - Math.abs(b.avgFret - currentAvgFret));
      nearby = suggestions.slice(0, 3);
    }
    suggestions = nearby;

    suggestions.sort((a, b) => {
      if (direction === 'descending') {
        return b.avgFret - a.avgFret;
      } else {
        return a.avgFret - b.avgFret;
      }
    });

    suggestions.forEach((s, idx) => {
      s.colorIndex = idx;
    });

    return suggestions;
  }, [currentPosition, currentDegrees, currentStringSet, config, cycle, direction, findTriadPositions]);

  // Update suggestions when position changes
  useEffect(() => {
    if (currentPosition && !isSelectingInitial && !isCycleComplete) {
      if (positionHistory.length >= allTriadsInCycle.length && currentDegrees && cycle && CYCLES[cycle]) {
        const nextDegrees = getNextTriadDegrees(currentDegrees, CYCLES[cycle]);
        const initialDegrees = positionHistory[0]?.degrees;
        if (initialDegrees &&
          JSON.stringify([...nextDegrees].sort()) === JSON.stringify([...initialDegrees].sort())) {
          setIsCycleComplete(true);
          setSuggestedTriads([]);
          setIsSelectingSuggestion(false);
          setHoveredTriad(null);
          hoveredTriadRef.current = null;
          return;
        }
      }

      const newSuggestions = calculateSuggestions();
      setSuggestedTriads(newSuggestions);
      setIsSelectingSuggestion(true);
      setHoveredTriad(null);
      hoveredTriadRef.current = null;
    }
  }, [currentPosition, isSelectingInitial, isCycleComplete, calculateSuggestions, positionHistory, currentDegrees, cycle, allTriadsInCycle]);

  // Select a suggestion and advance
  const selectSuggestion = useCallback((suggestion) => {
    const nextPos = {
      positions: suggestion.positions,
      stringSet: suggestion.stringSet,
      degrees: suggestion.degrees,
      notes: suggestion.notes
    };

    const newHistory = positionHistory.slice(0, historyIndex + 1);
    newHistory.push(nextPos);

    setCurrentPosition(suggestion.positions);
    setCurrentDegrees(suggestion.degrees);
    setCurrentStringSet(suggestion.stringSet);
    setPositionHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);

    if (onPositionChange) {
      onPositionChange({ canGoNext: true, canGoPrevious: true });
    }
  }, [positionHistory, historyIndex, onPositionChange, setCurrentPosition, setCurrentDegrees, setCurrentStringSet, setPositionHistory, setHistoryIndex]);

  // Hover handler — find which triad(s) contain the hovered fret, disambiguate with Y position
  const handleHover = useCallback((stringIndex, fret, nativeEvent) => {
    if (!isSelectingSuggestion || suggestedTriads.length === 0) {
      if (hoveredTriadRef.current !== null) {
        setHoveredTriad(null);
        hoveredTriadRef.current = null;
      }
      return;
    }

    const matchingTriads = suggestedTriads.filter(suggestion =>
      suggestion.positions.some(p => p.string === stringIndex && p.fret === fret)
    );

    if (matchingTriads.length === 0) {
      if (hoveredTriadRef.current !== null) {
        setHoveredTriad(null);
        hoveredTriadRef.current = null;
      }
      return;
    }

    let picked;
    if (matchingTriads.length === 1) {
      picked = matchingTriads[0];
    } else {
      // Disambiguate using mouse Y position relative to fret element center
      const rect = nativeEvent.currentTarget.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      const isTopHalf = nativeEvent.clientY < midY;
      // Sort by colorIndex: bottom half = lower index (closer in direction), top half = higher
      const sorted = [...matchingTriads].sort((a, b) => a.colorIndex - b.colorIndex);
      picked = isTopHalf ? sorted[1] || sorted[0] : sorted[0];
    }

    // Only update state if the picked triad changed (avoid unnecessary re-renders)
    if (hoveredTriadRef.current !== picked) {
      hoveredTriadRef.current = picked;
      setHoveredTriad(picked);
    }
  }, [isSelectingSuggestion, suggestedTriads]);

  // Fret interaction handler
  const handleFretInteraction = useCallback((stringIndex, fret, note, eventType, nativeEvent) => {
    if (isSelectingInitial) {
      if (eventType === 'click') {
        playNote(stringIndex, fret);
        handleFretClick(stringIndex, fret, note);
      }
    } else if (isSelectingSuggestion) {
      if (eventType === 'mousemove' && nativeEvent) {
        handleHover(stringIndex, fret, nativeEvent);
      } else if (eventType === 'click') {
        if (hoveredTriadRef.current) {
          playNote(stringIndex, fret);
          selectSuggestion(hoveredTriadRef.current);
          setHoveredTriad(null);
          hoveredTriadRef.current = null;
        }
      }
    }
  }, [isSelectingInitial, isSelectingSuggestion, handleFretClick, handleHover, selectSuggestion, playNote]);

  // Clear hover when leaving fretboard
  const handleFretboardMouseLeave = useCallback(() => {
    setHoveredTriad(null);
    hoveredTriadRef.current = null;
  }, []);

  // Custom reset
  const customReset = useCallback(() => {
    stopAll();
    reset();
    setSuggestedTriads([]);
    setIsSelectingSuggestion(false);
    setIsCycleComplete(false);
    setHoveredTriad(null);
    hoveredTriadRef.current = null;
  }, [reset, stopAll]);

  // Go to next: loop through history when cycle complete, otherwise auto-select first suggestion
  const goToNext = useCallback(() => {
    if (isCycleComplete) {
      const newIndex = (historyIndex + 1) % positionHistory.length;
      const nextPos = positionHistory[newIndex];
      setCurrentPosition(nextPos.positions);
      setCurrentDegrees(nextPos.degrees);
      setCurrentStringSet(nextPos.stringSet);
      setHistoryIndex(newIndex);
      playTriad(nextPos.positions);
    } else if (suggestedTriads.length > 0) {
      selectSuggestion(suggestedTriads[0]);
    }
  }, [isCycleComplete, historyIndex, positionHistory, suggestedTriads, selectSuggestion, setCurrentPosition, setCurrentDegrees, setCurrentStringSet, setHistoryIndex, playTriad]);

  // Go to previous: loop through history when cycle complete, otherwise linear history
  const customGoToPrevious = useCallback(() => {
    if (isCycleComplete) {
      const newIndex = (historyIndex - 1 + positionHistory.length) % positionHistory.length;
      const prevPos = positionHistory[newIndex];
      setCurrentPosition(prevPos.positions);
      setCurrentDegrees(prevPos.degrees);
      setCurrentStringSet(prevPos.stringSet);
      setHistoryIndex(newIndex);
      playTriad(prevPos.positions);
    } else {
      goToPrevious();
    }
  }, [isCycleComplete, historyIndex, positionHistory, goToPrevious, setCurrentPosition, setCurrentDegrees, setCurrentStringSet, setHistoryIndex, playTriad]);

  // Register navigation handlers
  useEffect(() => {
    if (onPositionChange) {
      onPositionChange({
        onNext: goToNext,
        onPrevious: customGoToPrevious,
        onReset: customReset,
        canGoNext: !isSelectingInitial && (isCycleComplete || suggestedTriads.length > 0),
        canGoPrevious: isCycleComplete || historyIndex > 0
      });
    }
  }, [goToNext, customGoToPrevious, customReset, historyIndex, isSelectingInitial, isCycleComplete, suggestedTriads, onPositionChange]);

  return (
    <div>
      {/* Select Initial Triad */}
      {isSelectingInitial && (
        <div className="selection-toast suggestions-toast">
          <div className="selection-toast-content">
            <div className="selection-toast-title">Select Initial Triad</div>
            <div className="selection-toast-message">
              Click 3 notes on the fretboard
            </div>
            <div className="selection-progress">
              <div className="selection-progress-bar">
                <div
                  className="selection-progress-fill"
                  style={{ width: `${(selectedPositions.length / 3) * 100}%` }}
                ></div>
              </div>
              <div className="selection-count">
                {selectedPositions.length} / 3 selected
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Active - show suggestions */}
      {!isSelectingInitial && currentPosition && !isCycleComplete && (
        <div className="selection-toast suggestions-toast active">
          <div className="selection-toast-content">
            <div className="selection-toast-title">Choose Your Path</div>
            <div className="suggestions-info">
              <div>Current: <strong>{currentTriadName}</strong></div>
              <div>Next: <strong>{nextTriadName}</strong> ({suggestedTriads.length} options)</div>
            </div>
            <div className="suggestions-legend">
              <div className="legend-hint">Hover over a triad to preview, click to select</div>
            </div>
          </div>
        </div>
      )}

      {/* Cycle complete - review mode with looping navigation */}
      {!isSelectingInitial && currentPosition && isCycleComplete && (
        <div className="selection-toast suggestions-toast active">
          <div className="selection-toast-content">
            <div className="selection-toast-title">Cycle Complete</div>
            <div className="suggestions-info">
              <div>Current: <strong>{currentTriadName}</strong></div>
              <div>Position {(isPlaying && currentPlayingIndex >= 0 ? currentPlayingIndex : historyIndex) + 1} of {positionHistory.length}</div>
            </div>
            <div className="suggestions-legend">
              <div className="legend-hint">Use Next / Previous to loop through your path</div>
            </div>
            <button
              className={`play-all-btn${isPlaying ? ' playing' : ''}`}
              onClick={isPlaying ? stopAll : () => playSequence(positionHistory)}
              disabled={!isLoaded}
            >
              {isPlaying ? 'Stop' : 'Play All'}
            </button>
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
        className="fretboard hover-mode"
        onMouseLeave={handleFretboardMouseLeave}
      >
        {FRETBOARD_DATA.map((string, index) => (
          <String
            key={index}
            string={string}
            index={index}
            highlightedPositions={isSelectingInitial ? highlightedPositions : (
              isPlaying && currentPlayingIndex >= 0 && positionHistory[currentPlayingIndex]
                ? positionHistory[currentPlayingIndex].positions
                : (currentPosition || [])
            )}
            selectedPositions={isSelectingInitial ? selectedPositions : []}
            areaHighlightedPositions={[]}
            hoverPreviewPositions={hoveredTriad?.positions || []}
            neckArea={null}
            suggestedTriads={!isSelectingInitial && !isCycleComplete ? suggestedTriads : []}
            onFretClick={handleFretClick}
            onFretInteraction={handleFretInteraction}
            approachMode="hover"
            isSelectingNeckAreaTriad={false}
            isSelectingSuggestion={isSelectingSuggestion}
          />
        ))}
      </div>
    </div>
  );
}
