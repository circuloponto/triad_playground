import { useEffect, useState, useCallback, useRef } from 'react';
import String from '../string.jsx';
import '../fretboard.css';
import { useFretboardBase, CYCLES, getNextTriadDegrees, buildTriadFromDegrees, getScaleDegreeNote, areEnharmonic, formatNotes } from '../../hooks/useFretboardBase';
import { useGuitarSound } from '../../hooks/useGuitarSound';

export default function CarouselMode({ config, cycle, direction, onPositionChange }) {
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

  // Suggestions state
  const [suggestedTriads, setSuggestedTriads] = useState([]);
  const [isSelectingSuggestion, setIsSelectingSuggestion] = useState(false);
  const [isCycleComplete, setIsCycleComplete] = useState(false);

  // Carousel state: index into suggestedTriads for the one currently previewed
  const [previewIndex, setPreviewIndex] = useState(0);

  // Touch swipe refs
  const touchStartRef = useRef(null);
  // Wheel debounce: accumulate delta and only advance when threshold crossed
  const wheelCooldownRef = useRef(false);
  const wheelAccumRef = useRef(0);
  const wheelResetTimerRef = useRef(null);

  // Reset state when cycle or config changes
  useEffect(() => {
    setIsCycleComplete(false);
    setSuggestedTriads([]);
    setIsSelectingSuggestion(false);
    setPreviewIndex(0);
  }, [config, cycle]);

  // Find all valid triad positions (same as SuggestionsMode)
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
          setPreviewIndex(0);
          return;
        }
      }

      const newSuggestions = calculateSuggestions();
      setSuggestedTriads(newSuggestions);
      setIsSelectingSuggestion(newSuggestions.length > 0);
      setPreviewIndex(0);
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
    playTriad(suggestion.positions);

    if (onPositionChange) {
      onPositionChange({ canGoNext: true, canGoPrevious: true });
    }
  }, [positionHistory, historyIndex, onPositionChange, setCurrentPosition, setCurrentDegrees, setCurrentStringSet, setPositionHistory, setHistoryIndex, playTriad]);

  // Browse: go to next/previous preview option
  const browseNext = useCallback(() => {
    if (suggestedTriads.length === 0) return;
    setPreviewIndex(prev => (prev + 1) % suggestedTriads.length);
  }, [suggestedTriads]);

  const browsePrevious = useCallback(() => {
    if (suggestedTriads.length === 0) return;
    setPreviewIndex(prev => (prev - 1 + suggestedTriads.length) % suggestedTriads.length);
  }, [suggestedTriads]);

  // Accept current preview
  const acceptPreview = useCallback(() => {
    if (suggestedTriads.length > 0 && suggestedTriads[previewIndex]) {
      selectSuggestion(suggestedTriads[previewIndex]);
    }
  }, [suggestedTriads, previewIndex, selectSuggestion]);

  // Fret interaction handler
  const handleFretInteraction = useCallback((stringIndex, fret, note, eventType) => {
    if (isSelectingInitial) {
      if (eventType === 'click') {
        playNote(stringIndex, fret);
        handleFretClick(stringIndex, fret, note);
      }
    } else if (isSelectingSuggestion) {
      if (eventType === 'click') {
        acceptPreview();
      }
    }
  }, [isSelectingInitial, isSelectingSuggestion, handleFretClick, acceptPreview, playNote]);

  // Scroll wheel to browse (accumulate delta, advance only on threshold)
  const handleWheel = useCallback((e) => {
    if (!isSelectingSuggestion || suggestedTriads.length <= 1) return;
    e.preventDefault();

    // While in cooldown after an advance, swallow all events
    if (wheelCooldownRef.current) return;

    // Accumulate scroll delta (use whichever axis has more movement)
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    wheelAccumRef.current += delta;

    // Reset accumulator if no scroll events for 200ms (new gesture)
    clearTimeout(wheelResetTimerRef.current);
    wheelResetTimerRef.current = setTimeout(() => {
      wheelAccumRef.current = 0;
    }, 200);

    // Only advance once accumulated delta crosses the threshold
    const threshold = 50;
    if (Math.abs(wheelAccumRef.current) >= threshold) {
      if (wheelAccumRef.current > 0) {
        browseNext();
      } else {
        browsePrevious();
      }
      // Reset accumulator and enter cooldown so inertia events are ignored
      wheelAccumRef.current = 0;
      wheelCooldownRef.current = true;
      setTimeout(() => {
        wheelCooldownRef.current = false;
      }, 400);
    }
  }, [isSelectingSuggestion, suggestedTriads, browseNext, browsePrevious]);

  // Keyboard arrows to browse, Enter to accept
  useEffect(() => {
    if (!isSelectingSuggestion) return;

    const handleKeyDown = (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        browseNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        browsePrevious();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        acceptPreview();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSelectingSuggestion, browseNext, browsePrevious, acceptPreview]);

  // Touch swipe to browse
  const handleTouchStart = useCallback((e) => {
    if (!isSelectingSuggestion) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, [isSelectingSuggestion]);

  const handleTouchEnd = useCallback((e) => {
    if (!isSelectingSuggestion || !touchStartRef.current) return;
    const deltaX = e.changedTouches[0].clientX - touchStartRef.current.x;
    const deltaY = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    // Only register horizontal swipes (ignore vertical scroll)
    if (Math.abs(deltaX) < 30 || Math.abs(deltaX) < Math.abs(deltaY)) {
      // Small movement = tap to accept
      if (Math.abs(deltaX) < 10 && Math.abs(deltaY) < 10) {
        acceptPreview();
      }
      return;
    }

    if (deltaX < 0) {
      browseNext();
    } else {
      browsePrevious();
    }
  }, [isSelectingSuggestion, browseNext, browsePrevious, acceptPreview]);

  // Custom reset
  const customReset = useCallback(() => {
    stopAll();
    reset();
    setSuggestedTriads([]);
    setIsSelectingSuggestion(false);
    setIsCycleComplete(false);
    setPreviewIndex(0);
  }, [reset, stopAll]);

  // Go to next: loop when cycle complete, auto-accept first when browsing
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
      selectSuggestion(suggestedTriads[previewIndex]);
    }
  }, [isCycleComplete, historyIndex, positionHistory, suggestedTriads, previewIndex, selectSuggestion, setCurrentPosition, setCurrentDegrees, setCurrentStringSet, setHistoryIndex, playTriad]);

  // Go to previous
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

  // Current preview positions (the one triad shown on the fretboard)
  const previewPositions = isSelectingSuggestion && suggestedTriads[previewIndex]
    ? suggestedTriads[previewIndex].positions
    : [];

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

      {/* Active - carousel browse */}
      {!isSelectingInitial && currentPosition && !isCycleComplete && suggestedTriads.length > 0 && (
        <div className="selection-toast suggestions-toast active">
          <div className="selection-toast-content">
            <div className="selection-toast-title">Choose Your Path</div>
            <div className="suggestions-info">
              <div>Current: <strong>{currentTriadName}</strong></div>
              <div>Next: <strong>{nextTriadName}</strong></div>
            </div>
            <div className="carousel-browse">
              <button className="carousel-browse-btn" onClick={browsePrevious}>&#8249;</button>
              <span className="carousel-counter">{previewIndex + 1} of {suggestedTriads.length}</span>
              <button className="carousel-browse-btn" onClick={browseNext}>&#8250;</button>
            </div>
            <div className="suggestions-legend">
              <div className="legend-hint">Scroll, swipe, or use arrows to browse. Click to select.</div>
            </div>
          </div>
        </div>
      )}

      {/* Cycle complete */}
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
        className="fretboard carousel-mode"
        onWheel={handleWheel}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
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
            hoverPreviewPositions={previewPositions}
            neckArea={null}
            suggestedTriads={[]}
            onFretClick={handleFretClick}
            onFretInteraction={handleFretInteraction}
            approachMode="carousel"
            isSelectingNeckAreaTriad={false}
            isSelectingSuggestion={isSelectingSuggestion}
          />
        ))}
      </div>
    </div>
  );
}
