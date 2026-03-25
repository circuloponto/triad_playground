import { useState, useEffect, useRef } from 'react';
import { validateProgression, parseProgression } from '../utils/chordParser';
import './ProgressionInput.css';

export default function ProgressionInput({ onProgressionChange, onStartProgression }) {
  const [inputValue, setInputValue] = useState('');
  const [validation, setValidation] = useState({ valid: false, error: null, chordCount: 0, invalidChord: null, suggestions: [] });
  const [parsedChords, setParsedChords] = useState([]);
  const lastChordsRef = useRef(null);
  const onProgressionChangeRef = useRef(onProgressionChange);

  // Keep the ref up to date
  useEffect(() => {
    onProgressionChangeRef.current = onProgressionChange;
  }, [onProgressionChange]);

  useEffect(() => {
    if (inputValue.trim().length === 0) {
      setValidation({ valid: false, error: null, chordCount: 0, invalidChord: null, suggestions: [] });
      setParsedChords([]);

      // Only call callback if we previously had chords
      if (lastChordsRef.current !== null && onProgressionChangeRef.current) {
        onProgressionChangeRef.current([]);
        lastChordsRef.current = null;
      }
      return;
    }

    const result = validateProgression(inputValue);
    setValidation(result);

    if (result.valid) {
      const chords = parseProgression(inputValue);
      setParsedChords(chords);

      // Only call callback if chords actually changed
      const chordsString = JSON.stringify(chords.map(c => c.originalSymbol));
      if (chordsString !== lastChordsRef.current && onProgressionChangeRef.current) {
        onProgressionChangeRef.current(chords);
        lastChordsRef.current = chordsString;
      }
    } else {
      setParsedChords([]);

      // Only call callback if we previously had chords
      if (lastChordsRef.current !== null && onProgressionChangeRef.current) {
        onProgressionChangeRef.current([]);
        lastChordsRef.current = null;
      }
    }
  }, [inputValue]); // Only depend on inputValue

  const handleStart = () => {
    if (validation.valid && parsedChords.length > 0 && onStartProgression) {
      onStartProgression(parsedChords);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && validation.valid) {
      handleStart();
    }
  };

  const handleSuggestionClick = (suggestion) => {
    // Replace the invalid chord with the suggestion
    const newValue = inputValue.replace(validation.invalidChord, suggestion);
    setInputValue(newValue);
  };

  return (
    <div className="progression-input-container">
      <div className="progression-input-header">
        <label htmlFor="progression-input" className="progression-label">
          Chord Progression
        </label>
        <div className="progression-help">
          Enter chords separated by spaces (e.g., "Cmaj7 Dm7 G7 Cmaj7")
        </div>
      </div>

      <div className="progression-input-wrapper">
        <input
          id="progression-input"
          type="text"
          className={`progression-input ${validation.error ? 'error' : validation.valid ? 'valid' : ''}`}
          placeholder="e.g., Cmaj7 Dm7 G7 Cmaj7"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyPress={handleKeyPress}
        />

        <button
          className="progression-start-btn"
          onClick={handleStart}
          disabled={!validation.valid}
        >
          Start
        </button>
      </div>

      {validation.error && (
        <div className="progression-error">
          <div className="error-message">{validation.error}</div>
          {validation.suggestions && validation.suggestions.length > 0 && (
            <div className="error-suggestions">
              <span className="suggestions-label">Did you mean:</span>
              {validation.suggestions.map((suggestion, idx) => (
                <button
                  key={idx}
                  className="suggestion-btn"
                  onClick={() => handleSuggestionClick(suggestion)}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {validation.valid && parsedChords.length > 0 && (
        <div className="progression-preview">
          <div className="progression-preview-label">
            {validation.chordCount} chord{validation.chordCount !== 1 ? 's' : ''}:
          </div>
          <div className="progression-preview-chords">
            {parsedChords.map((chord, idx) => (
              <div key={idx} className="progression-preview-chord">
                <span className="chord-symbol">{chord.originalSymbol}</span>
                <span className="chord-notes">{chord.notes.join(' ')}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

