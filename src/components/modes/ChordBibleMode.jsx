import { useState, useEffect } from "react";
import { FRETBOARD_NOTES } from "../../data/fretboardManual";
import { generateIntervalMap, detectChord, generateAllVoicings } from "../../utils/musicLogicManual";
import { CHORD_TYPES } from "../../data/chordsManual";
import "./ChordBibleMode.css";

// Inline Fret component
const Fret = ({ getInfo, note, interval, fretIndex, stringRowIndex, isSelected, isSuggested }) => {
    return (
        <div
            onClick={() => getInfo(note, fretIndex, stringRowIndex)}
            className={`fret ${isSelected ? 'selected' : ''} ${isSuggested ? 'suggested' : ''}`}
        >
            <span className="note">{note}</span>
            {interval && <span className="interval">{interval}</span>}
        </div>
    );
};

// Inline String component
const String = ({ getInfo, clickHistory, intervalMap, suggestedNotes, string, stringRowIndex }) => {
    return (
        <div className="string">
            {string.map((note, fretIndex) => {
                const isSelected = clickHistory.some(
                    item => item.fretIndex === fretIndex && item.stringRowIndex === stringRowIndex
                );

                const isSuggested = suggestedNotes.some(
                    p => p.fretIndex === fretIndex
                );

                return (
                    <Fret
                        key={fretIndex}
                        note={note}
                        interval={intervalMap ? intervalMap[stringRowIndex][fretIndex] : null}
                        fretIndex={fretIndex}
                        stringRowIndex={stringRowIndex}
                        isSelected={isSelected}
                        isSuggested={isSuggested}
                        getInfo={getInfo}
                    />
                );
            })}
        </div>
    );
};

const ChordBibleMode = () => {
    const [clickHistory, setClickHistory] = useState([]);
    const [intervalMap, setIntervalMap] = useState(null);
    const [detectedChord, setDetectedChord] = useState(null);
    const [suggestedVoicings, setSuggestedVoicings] = useState([]);
    const [suggestionIndex, setSuggestionIndex] = useState(-1);

    const getInfo = (note, fretIndex, stringRowIndex) => {
        setClickHistory(prev => {
            // Check if this exact fret is already selected
            const isAlreadySelected = prev.some(
                item => item.fretIndex === fretIndex && item.stringRowIndex === stringRowIndex
            );

            if (isAlreadySelected) {
                // Toggle OFF: Remove this fret from history
                return prev.filter(
                    item => !(item.fretIndex === fretIndex && item.stringRowIndex === stringRowIndex)
                );
            } else {
                // One per string: Remove any other fret on this same string
                const filtered = prev.filter(item => item.stringRowIndex !== stringRowIndex);

                // Generate interval map relative to this new note
                const newMap = generateIntervalMap(note, FRETBOARD_NOTES);

                // Add the new selection WITH its interval map and all metadata
                const newHistory = [...filtered, {
                    note,
                    fretIndex,
                    stringRowIndex,
                    intervalMap: newMap
                }];

                setIntervalMap(newMap);

                return newHistory;
            }
        });
    };

    // Effect to detect chord and generate voicings when selection changes
    useEffect(() => {
        const chord = detectChord(clickHistory, CHORD_TYPES);
        setDetectedChord(chord);

        if (chord) {
            // Pass the root, intervals, notes, chordType, AND user's input for prioritization
            const voicings = generateAllVoicings(chord.root, chord.intervalsUsed, FRETBOARD_NOTES, chord.chordType, clickHistory);
            // Skip the first voicing (it matches the user's own input)
            setSuggestedVoicings(voicings.slice(1));
            setSuggestionIndex(-1);
        } else {
            setSuggestedVoicings([]);
            setSuggestionIndex(-1);
        }
    }, [clickHistory]);

    const currentVoicing = suggestionIndex >= 0 ? (suggestedVoicings[suggestionIndex]?.notes || []) : [];

    return (
        <div className="fretboard-container">
            <div className="app-header">
                <h1 className="app-title">Chord Namer</h1>
            </div>
            {detectedChord && (
                <div className="chord-display">
                    <div className="chord-info">
                        <h2>{detectedChord.fullName}</h2>
                        <p>{detectedChord.details}</p>
                    </div>

                    {suggestedVoicings.length > 0 && (
                        <div className="voicing-controls">
                            <button
                                onClick={() => setSuggestionIndex(prev => prev < 0 ? suggestedVoicings.length - 1 : (prev - 1 + suggestedVoicings.length) % suggestedVoicings.length)}
                                className="nav-btn prev-btn"
                            >
                                Previous
                            </button>
                            <button
                                onClick={() => {
                                    setClickHistory([]);
                                    setSuggestedVoicings([]);
                                    setSuggestionIndex(-1);
                                    setDetectedChord(null);
                                    setIntervalMap(null);
                                }}
                                className="nav-btn reset-btn"
                            >
                                Reset
                            </button>
                            <button
                                onClick={() => setSuggestionIndex(prev => prev < 0 ? 0 : (prev + 1) % suggestedVoicings.length)}
                                className="nav-btn next-btn"
                            >
                                Next
                            </button>
                        </div>
                    )}
                    {suggestedVoicings.length > 0 && suggestionIndex >= 0 && (
                        <div className="voicing-info">
                            <span className="voicing-count">Voicing {suggestionIndex + 1} of {suggestedVoicings.length}</span>
                            <span className="voicing-type">{suggestedVoicings[suggestionIndex]?.type}</span>
                            <span className="voicing-stringset">{suggestedVoicings[suggestionIndex]?.stringset}</span>
                        </div>
                    )}
                </div>
            )}
            <div className="fretboard">
                {FRETBOARD_NOTES.map((string, index) => {
                    return (
                        <String
                            key={index}
                            string={string}
                            stringRowIndex={index}
                            clickHistory={clickHistory}
                            intervalMap={intervalMap}
                            suggestedNotes={currentVoicing.filter(p => p.stringIndex === index)}
                            getInfo={getInfo}
                        />
                    );
                })}
            </div>
        </div>
    );
};

export default ChordBibleMode;
