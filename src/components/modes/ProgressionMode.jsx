import { useEffect, useState, useCallback } from 'react';
import String from '../string.jsx';
import ProgressionInput from '../ProgressionInput.jsx';
import '../fretboard.css';
import { FRETBOARD_DATA } from '../../utils/fretboardData';
import { areEnharmonic } from '../../utils/fretboardUtils';
import { useGuitarSound } from '../../hooks/useGuitarSound';

export default function ProgressionMode({ config, cycle, direction, onPositionChange }) {
  // Progression specific state
  const [progression, setProgression] = useState([]);
  const [progressionStarted, setProgressionStarted] = useState(false);
  const [progressionIndex, setProgressionIndex] = useState(0);
  const [progressionSelectedPositions, setProgressionSelectedPositions] = useState([]);
  const [progressionHighlightedNotes, setProgressionHighlightedNotes] = useState([]);
  const [isSelectingProgressionChord, setIsSelectingProgressionChord] = useState(false);
  
  const [currentPosition, setCurrentPosition] = useState(null);
  const [currentStringSet, setCurrentStringSet] = useState([5, 4, 3]);
  const [positionHistory, setPositionHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  // Audio
  const { playNote, playTriad, playSequence, stopAll, isPlaying, isLoaded, currentPlayingIndex } = useGuitarSound();

  // Reset when progression starts
  useEffect(() => {
    if (progressionStarted && progression.length > 0) {
      setProgressionIndex(0);
      setCurrentPosition(null);
      setPositionHistory([]);
      setHistoryIndex(-1);
      setIsSelectingProgressionChord(true);
      setProgressionSelectedPositions([]);

      // Highlight all positions of the first chord's notes
      const firstChord = progression[0];
      const positions = [];
      for (let stringIndex = 0; stringIndex < FRETBOARD_DATA.length; stringIndex++) {
        for (let fret = 0; fret < FRETBOARD_DATA[stringIndex].length; fret++) {
          const note = FRETBOARD_DATA[stringIndex][fret];
          if (firstChord.notes.some(n => n === note || areEnharmonic(n, note))) {
            positions.push({ string: stringIndex, fret, note });
          }
        }
      }
      setProgressionHighlightedNotes(positions);
    }
  }, [progressionStarted, progression]);

  // Handle clicking on a progression note
  const handleProgressionClick = useCallback((stringIndex, fretIndex, note) => {
    if (!isSelectingProgressionChord) return;

    const isValidNote = progressionHighlightedNotes.some(
      pos => pos.string === stringIndex && pos.fret === fretIndex
    );
    if (!isValidNote) return;

    const position = { string: stringIndex, fret: fretIndex, note };

    const existingIndex = progressionSelectedPositions.findIndex(
      p => p.string === stringIndex && p.fret === fretIndex
    );

    if (existingIndex >= 0) {
      const newSelected = progressionSelectedPositions.filter((_, i) => i !== existingIndex);
      setProgressionSelectedPositions(newSelected);
      return;
    }

    const currentChordIndex = positionHistory.length;
    const currentChord = progression[currentChordIndex];
    if (!currentChord) return;

    const requiredNotes = currentChord.voiceCount;

    // If this string already has a selected note, swap it for the new one
    const sameStringIndex = progressionSelectedPositions.findIndex(p => p.string === stringIndex);
    let baseSelected = progressionSelectedPositions;
    if (sameStringIndex >= 0) {
      baseSelected = progressionSelectedPositions.filter((_, i) => i !== sameStringIndex);
    } else if (progressionSelectedPositions.length >= requiredNotes) {
      return;
    }

    const newSelected = [...baseSelected, position];
    setProgressionSelectedPositions(newSelected);

    if (newSelected.length === requiredNotes) {
      const selectedFrets = newSelected.map(p => p.fret);
      const minFret = Math.min(...selectedFrets);
      const maxFret = Math.max(...selectedFrets);
      const totalSpan = maxFret - minFret;
      const allowedSpan = requiredNotes <= 3 ? 4 : (requiredNotes === 4 ? 5 : 6);

      if (totalSpan > allowedSpan) {
        setProgressionSelectedPositions(newSelected.slice(0, -1));
        return;
      }

      const strings = newSelected.map(p => p.string).sort((a, b) => b - a);
      const newHistory = [...positionHistory, {
        positions: newSelected,
        stringSet: strings,
        chordIndex: currentChordIndex
      }];

      setCurrentPosition(newSelected);
      setCurrentStringSet(strings);
      setPositionHistory(newHistory);
      setHistoryIndex(newHistory.length - 1);
      setProgressionIndex(currentChordIndex);
      setProgressionSelectedPositions([]);

      const allPositionsEstablished = newHistory.length === progression.length;

      if (allPositionsEstablished) {
        setProgressionHighlightedNotes([]);
        setIsSelectingProgressionChord(false);
      } else {
        const nextChord = progression[currentChordIndex + 1];
        const positions = [];
        for (let si = 0; si < FRETBOARD_DATA.length; si++) {
          for (let f = 0; f < FRETBOARD_DATA[si].length; f++) {
            const n = FRETBOARD_DATA[si][f];
            if (nextChord.notes.some(cn => cn === n || areEnharmonic(cn, n))) {
              positions.push({ string: si, fret: f, note: n });
            }
          }
        }
        setProgressionHighlightedNotes(positions);
      }

      if (onPositionChange) {
        onPositionChange({
          canGoNext: allPositionsEstablished,
          canGoPrevious: newHistory.length > 1
        });
      }
    }
  }, [isSelectingProgressionChord, progressionHighlightedNotes, progressionSelectedPositions, positionHistory, progression, onPositionChange]);

  // Handle fret interaction
  const handleFretInteraction = useCallback((stringIndex, fret, note, eventType) => {
    if (eventType === 'click' && isSelectingProgressionChord) {
      playNote(stringIndex, fret);
      handleProgressionClick(stringIndex, fret, note);
    }
  }, [isSelectingProgressionChord, handleProgressionClick, playNote]);

  // Go to next position (cycle through established positions)
  const goToNext = useCallback(() => {
    if (positionHistory.length !== progression.length) return;

    const nextIndex = (progressionIndex + 1) % progression.length;
    const nextPos = positionHistory[nextIndex];

    if (nextPos) {
      setCurrentPosition(nextPos.positions);
      setCurrentStringSet(nextPos.stringSet);
      setProgressionIndex(nextIndex);
      setHistoryIndex(nextIndex);
      playTriad(nextPos.positions);

      if (onPositionChange) {
        onPositionChange({
          canGoNext: true,
          canGoPrevious: true
        });
      }
    }
  }, [positionHistory, progression, progressionIndex, onPositionChange, playTriad]);

  // Go to previous position
  const goToPrevious = useCallback(() => {
    if (positionHistory.length !== progression.length) return;

    const prevIndex = (progressionIndex - 1 + progression.length) % progression.length;
    const prevPos = positionHistory[prevIndex];

    if (prevPos) {
      setCurrentPosition(prevPos.positions);
      setCurrentStringSet(prevPos.stringSet);
      setProgressionIndex(prevIndex);
      setHistoryIndex(prevIndex);
      playTriad(prevPos.positions);

      if (onPositionChange) {
        onPositionChange({
          canGoNext: true,
          canGoPrevious: true
        });
      }
    }
  }, [positionHistory, progression, progressionIndex, onPositionChange, playTriad]);

  // Reset
  const reset = useCallback(() => {
    stopAll();
    setProgressionStarted(false);
    setProgression([]);
    setProgressionIndex(0);
    setCurrentPosition(null);
    setPositionHistory([]);
    setHistoryIndex(-1);
    setProgressionSelectedPositions([]);
    setProgressionHighlightedNotes([]);
    setIsSelectingProgressionChord(false);

    if (onPositionChange) {
      onPositionChange({
        canGoNext: false,
        canGoPrevious: false
      });
    }
  }, [onPositionChange, stopAll]);

  // Register navigation handlers
  useEffect(() => {
    if (onPositionChange) {
      onPositionChange({
        onNext: goToNext,
        onPrevious: goToPrevious,
        onReset: reset,
        canGoNext: positionHistory.length === progression.length && progression.length > 0,
        canGoPrevious: positionHistory.length === progression.length && progression.length > 0
      });
    }
  }, [goToNext, goToPrevious, reset, positionHistory, progression, onPositionChange]);

  const handleProgressionChange = (parsedChords) => {
    setProgression(parsedChords);
  };

  const handleStartProgression = (parsedChords) => {
    setProgression(parsedChords);
    setProgressionStarted(true);
  };

  return (
    <div>
      {/* Progression Input */}
      <ProgressionInput
        onProgressionChange={handleProgressionChange}
        onStartProgression={handleStartProgression}
      />

      {/* Selecting chord notes */}
      {isSelectingProgressionChord && progression.length > 0 && (
        <div className="selection-toast progression-toast">
          <div className="selection-toast-content">
            <div className="selection-toast-title">
              Select {progression[positionHistory.length]?.originalSymbol} Position
            </div>
            <div className="selection-toast-message">
              Click {progression[positionHistory.length]?.voiceCount} notes to build your voicing
            </div>
            <div className="selection-progress">
              <div className="selection-progress-bar">
                <div
                  className="selection-progress-fill"
                  style={{ width: `${(progressionSelectedPositions.length / (progression[positionHistory.length]?.voiceCount || 3)) * 100}%` }}
                ></div>
              </div>
              <div className="selection-count">
                {progressionSelectedPositions.length} / {progression[positionHistory.length]?.voiceCount || 3} selected
              </div>
            </div>
            <div className="suggestions-info" style={{ marginTop: '8px', opacity: 0.7 }}>
              <div>Chord {positionHistory.length + 1} of {progression.length}</div>
            </div>
          </div>
        </div>
      )}

      {/* Cycling through established positions */}
      {!isSelectingProgressionChord && currentPosition && progression.length > 0 && (
        <div className="selection-toast progression-toast active">
          <div className="selection-toast-content">
            <div className="selection-toast-title">Cycling Progression</div>
            <div className="suggestions-info">
              <div>Current: <strong>{progression[isPlaying && currentPlayingIndex >= 0 ? currentPlayingIndex : progressionIndex]?.originalSymbol}</strong> ({(isPlaying && currentPlayingIndex >= 0 ? currentPlayingIndex : progressionIndex) + 1}/{progression.length})</div>
              <div style={{ color: '#B8976C', fontWeight: 600 }}>Use Next/Previous to cycle ↔</div>
            </div>
            {positionHistory.length > 1 && (
              <button
                className="play-all-btn"
                onClick={isPlaying ? stopAll : () => playSequence(positionHistory)}
                disabled={!isLoaded}
              >
                {isPlaying ? '■ Stop' : '▶ Play All'}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="fretboard progression-mode">
        {FRETBOARD_DATA.map((string, index) => (
          <String
            key={index}
            string={string}
            index={index}
            highlightedPositions={
              isSelectingProgressionChord ? progressionHighlightedNotes :
              isPlaying && currentPlayingIndex >= 0 && positionHistory[currentPlayingIndex]
                ? positionHistory[currentPlayingIndex].positions
                : currentPosition ? currentPosition : []
            }
            selectedPositions={isSelectingProgressionChord ? progressionSelectedPositions : []}
            areaHighlightedPositions={[]}
            neckArea={null}
            suggestedTriads={[]}
            onFretClick={() => {}}
            onFretInteraction={handleFretInteraction}
            approachMode="progression"
            isSelectingNeckAreaTriad={false}
            isSelectingSuggestion={isSelectingProgressionChord}
          />
        ))}
      </div>
    </div>
  );
}

