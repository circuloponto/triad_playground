import { useEffect, useCallback } from 'react';
import String from '../string.jsx';
import '../fretboard.css';
import { useFretboardBase, CYCLES, getNextTriadDegrees, buildTriadFromDegrees, getScaleDegreeNote, areEnharmonic, formatNotes } from '../../hooks/useFretboardBase';
import { getNextChordPosition } from '../../utils/chordProgression';
import { useGuitarSound } from '../../hooks/useGuitarSound';

export default function LinearMode({ config, cycle, direction, onPositionChange }) {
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
    initialPosition,
    precomputedPositions,
    currentTriadName,
    nextTriadName,
    handleFretClick,
    goToPrevious,
    reset,
    FRETBOARD_DATA
  } = useFretboardBase({ config, cycle, direction, onPositionChange });

  // Audio
  const { playNote, playTriad, stopAll } = useGuitarSound();

  // Wrap fret click to play note sound
  const handleFretClickWithSound = useCallback((stringIndex, fret, note) => {
    playNote(stringIndex, fret);
    handleFretClick(stringIndex, fret, note);
  }, [handleFretClick, playNote]);

  // Wrap goToPrevious to play triad sound
  const customGoToPrevious = useCallback(() => {
    if (historyIndex > 0) {
      const prevPos = positionHistory[historyIndex - 1];
      if (prevPos) playTriad(prevPos.positions);
    }
    goToPrevious();
  }, [historyIndex, positionHistory, goToPrevious, playTriad]);

  // Wrap reset to stop audio
  const customReset = useCallback(() => {
    stopAll();
    reset();
  }, [stopAll, reset]);

  // Go to next position
  const goToNext = useCallback(() => {
    if (!currentPosition || !CYCLES[cycle]) return;

    const result = getNextChordPosition({
      currentPosition,
      currentDegrees,
      currentStringSet,
      cycle: CYCLES[cycle],
      config,
      direction,
      fretboard: FRETBOARD_DATA,
      initialPosition,
      allTriadsInCycle,
      precomputedPositions,
      approachMode: 'linear',
      neckArea: null
    });

    if (result) {
      if (result.loopToInitial && initialPosition) {
        const newHistory = positionHistory.slice(0, historyIndex + 1);
        newHistory.push(initialPosition);

        setCurrentPosition(initialPosition.positions);
        setCurrentDegrees(initialPosition.degrees);
        setCurrentStringSet(initialPosition.stringSet);
        setPositionHistory(newHistory);
        setHistoryIndex(newHistory.length - 1);
        playTriad(initialPosition.positions);

        if (onPositionChange) {
          onPositionChange({ canGoNext: true, canGoPrevious: true });
        }
        return;
      }

      const nextPos = {
        positions: result.positions,
        stringSet: result.stringSet,
        degrees: result.degrees,
        notes: result.notes
      };

      const newHistory = positionHistory.slice(0, historyIndex + 1);
      newHistory.push(nextPos);

      setCurrentPosition(result.positions);
      setCurrentDegrees(result.degrees);
      setCurrentStringSet(result.stringSet);
      setPositionHistory(newHistory);
      setHistoryIndex(newHistory.length - 1);
      playTriad(result.positions);

      if (onPositionChange) {
        onPositionChange({ canGoNext: true, canGoPrevious: true });
      }
    }
  }, [currentPosition, currentDegrees, currentStringSet, cycle, config, direction, positionHistory, historyIndex, onPositionChange, initialPosition, allTriadsInCycle, precomputedPositions, FRETBOARD_DATA, setCurrentPosition, setCurrentDegrees, setCurrentStringSet, setPositionHistory, setHistoryIndex, playTriad]);

  // Register navigation handlers
  useEffect(() => {
    if (onPositionChange) {
      onPositionChange({
        onNext: goToNext,
        onPrevious: customGoToPrevious,
        onReset: customReset,
        canGoNext: !isSelectingInitial,
        canGoPrevious: historyIndex > 0
      });
    }
  }, [goToNext, customGoToPrevious, customReset, historyIndex, isSelectingInitial, onPositionChange]);

  return (
    <div>
      {/* Select Initial Triad */}
      {isSelectingInitial && (
        <div className="selection-toast">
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

      {/* Current triad info */}
      {!isSelectingInitial && currentPosition && (
        <div className="selection-toast active">
          <div className="selection-toast-content">
            <div className="selection-toast-title">Linear Mode</div>
            <div className="suggestions-info">
              <div>Current: <strong>{currentTriadName}</strong></div>
              <div>Next: <strong>{nextTriadName}</strong></div>
              <div>String Set: [{currentStringSet.join(', ')}]</div>
            </div>
          </div>
        </div>
      )}

      <div className="fretboard">
        {FRETBOARD_DATA.map((string, index) => (
          <String
            key={index}
            string={string}
            index={index}
            highlightedPositions={isSelectingInitial ? highlightedPositions : (currentPosition || [])}
            selectedPositions={selectedPositions}
            areaHighlightedPositions={[]}
            neckArea={null}
            suggestedTriads={[]}
            onFretClick={handleFretClickWithSound}
            onFretInteraction={handleFretClickWithSound}
            approachMode="linear"
            isSelectingNeckAreaTriad={false}
            isSelectingSuggestion={false}
          />
        ))}
      </div>
    </div>
  );
}

