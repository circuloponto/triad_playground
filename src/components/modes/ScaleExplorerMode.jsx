import { useState, useMemo, useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { FRETBOARD_NOTES } from '../../data/fretboardManual';
import {
    CHROMATIC_SCALE,
    normalizeNote,
    generateScaleChords,
    findScalePositions,
    getRomanNumeral
} from '../../utils/musicLogicManual';
import './ScaleExplorerMode.css';

// Generate playable voicings for a chord with VERY strict constraints
// Rules: consecutive strings only, max 3 fret span (5 for diminished), max 2 fret jump between adjacent strings
const generatePlayableVoicings = (chordNotes, fretboardNotes, chordQuality = null) => {
    const voicings = [];
    const numStrings = fretboardNotes.length; // 0=high E, 5=low E
    const numFrets = fretboardNotes[0].length;
    const numNotes = chordNotes.length;
    
    // Diminished chords need wider fret span due to their interval structure
    const isDiminished = chordQuality && 
        (chordQuality.name.toLowerCase().includes('diminished') || 
         chordQuality.symbol === 'dim' || 
         chordQuality.symbol === '°');
    
    const MAX_FRET_SPAN = isDiminished ? 4 : 3; // 5 fret positions for diminished, 4 for others
    const MAX_ADJACENT_JUMP = isDiminished ? 3 : 2; // Also allow slightly wider jumps for diminished
    
    // Normalize chord notes
    const normalizedNotes = chordNotes.map(n => normalizeNote(n));
    
    // Build a position map: for each note, all frets where it appears on each string
    const notePositions = {};
    normalizedNotes.forEach(note => {
        notePositions[note] = [];
        for (let stringIdx = 0; stringIdx < numStrings; stringIdx++) {
            for (let fretIdx = 0; fretIdx < numFrets; fretIdx++) {
                if (normalizeNote(fretboardNotes[stringIdx][fretIdx]) === note) {
                    notePositions[note].push({ stringIndex: stringIdx, fretIndex: fretIdx, note });
                }
            }
        }
    });
    
    // Check if voicing has acceptable adjacent string jumps (compact)
    const isCompact = (voicing) => {
        if (voicing.length < 2) return true;
        // Sort by string index (bass to treble)
        const sorted = [...voicing].sort((a, b) => b.stringIndex - a.stringIndex);
        for (let i = 0; i < sorted.length - 1; i++) {
            const fretDiff = Math.abs(sorted[i].fretIndex - sorted[i + 1].fretIndex);
            if (fretDiff > MAX_ADJACENT_JUMP) return false;
        }
        return true;
    };
    
    // For each set of consecutive strings
    for (let startString = 0; startString <= numStrings - numNotes; startString++) {
        const stringsUsed = [];
        for (let i = 0; i < numNotes; i++) {
            stringsUsed.push(startString + i);
        }
        
        // Build voicings by trying all note assignments to these strings
        const buildVoicing = (noteIdx, currentVoicing, usedNotes) => {
            if (noteIdx === stringsUsed.length) {
                // Complete voicing - validate it
                const frets = currentVoicing.map(p => p.fretIndex);
                const minFret = Math.min(...frets);
                const maxFret = Math.max(...frets);
                const span = maxFret - minFret;

                // Check fret span (including open strings)
                if (span > MAX_FRET_SPAN) return;
                
                // Check that voicing is compact (no big jumps between adjacent strings)
                if (!isCompact(currentVoicing)) return;
                
                // Check that all notes are used exactly once
                if (usedNotes.size === numNotes) {
                    voicings.push([...currentVoicing]);
                }
                return;
            }
            
            const stringIdx = stringsUsed[noteIdx];
            
            // Try each unused note on this string
            for (const note of normalizedNotes) {
                if (usedNotes.has(note)) continue;
                
                // Find positions of this note on this string
                const positions = notePositions[note].filter(p => p.stringIndex === stringIdx);
                
                for (const pos of positions) {
                    // Early pruning: check span so far
                    const newVoicing = [...currentVoicing, pos];
                    const frets = newVoicing.map(p => p.fretIndex);
                    const nonOpenFrets = frets.filter(f => f > 0);
                    
                    if (nonOpenFrets.length > 0) {
                        const span = Math.max(...nonOpenFrets) - Math.min(...nonOpenFrets);
                        if (span > MAX_FRET_SPAN) continue;
                    }
                    
                    // Early pruning: check compactness so far
                    if (!isCompact(newVoicing)) continue;
                    
                    usedNotes.add(note);
                    buildVoicing(noteIdx + 1, newVoicing, usedNotes);
                    usedNotes.delete(note);
                }
            }
        };
        
        buildVoicing(0, [], new Set());
    }
    
    // Remove duplicates
    const uniqueVoicings = [];
    const seen = new Set();
    for (const voicing of voicings) {
        const key = voicing.map(p => `${p.stringIndex}-${p.fretIndex}`).sort().join('|');
        if (!seen.has(key)) {
            seen.add(key);
            uniqueVoicings.push(voicing);
        }
    }
    
    // Get string set identifier (which consecutive strings are used)
    const getStringSet = (voicing) => {
        const sorted = [...voicing].sort((a, b) => b.stringIndex - a.stringIndex);
        // Return the highest string index (bass string) to identify the string set
        return sorted[0].stringIndex;
    };
    
    // Get bass note fret position (for left-to-right ordering)
    const getBassNoteFret = (voicing) => {
        const sorted = [...voicing].sort((a, b) => b.stringIndex - a.stringIndex);
        return sorted[0].fretIndex;
    };
    
    // Sort voicings:
    // 1. Primary: by string set (bass to treble - higher string index first)
    // 2. Secondary: by bass note fret position (left to right - lower fret first)
    uniqueVoicings.sort((a, b) => {
        const stringSetA = getStringSet(a);
        const stringSetB = getStringSet(b);
        
        // First sort by string set (higher string index = lower pitch bass = comes first)
        if (stringSetB !== stringSetA) {
            return stringSetB - stringSetA;
        }
        
        // Then sort by bass note fret (lower fret = left on fretboard = comes first)
        const bassFretA = getBassNoteFret(a);
        const bassFretB = getBassNoteFret(b);
        return bassFretA - bassFretB;
    });
    
    // Return all voicings (no limit)
    return uniqueVoicings;
};

const ScaleExplorerMode = ({ onBack }) => {
    // Scale input state - just the notes, no root needed
    const [scaleNotes, setScaleNotes] = useState([]);
    
    // Extension level: 3=triads, 4=7ths, 5=9ths, 6=11ths, 7=13ths
    const [extensionLevel, setExtensionLevel] = useState(3);
    
    // Currently selected chord in the cycle
    const [selectedChordIndex, setSelectedChordIndex] = useState(null);
    
    // Current voicing index for the selected chord
    const [voicingIndex, setVoicingIndex] = useState(0);
    
    // Generate chords from scale
    const scaleChords = useMemo(() => {
        if (scaleNotes.length < 3) return [];
        try {
            const chords = generateScaleChords(scaleNotes, extensionLevel);
            return chords;
        } catch (err) {
            console.error('Error generating chords:', err);
            return [];
        }
    }, [scaleNotes, extensionLevel]);
    
    // Find all scale positions on fretboard
    const scalePositions = useMemo(() => {
        if (scaleNotes.length === 0) return [];
        return findScalePositions(scaleNotes, FRETBOARD_NOTES);
    }, [scaleNotes]);
    
    // Generate voicings for the selected chord
    const chordVoicings = useMemo(() => {
        if (selectedChordIndex === null || !scaleChords[selectedChordIndex]) return [];
        const chord = scaleChords[selectedChordIndex];
        return generatePlayableVoicings(chord.notes, FRETBOARD_NOTES, chord.quality);
    }, [selectedChordIndex, scaleChords]);
    
    // Current voicing positions
    const currentVoicing = chordVoicings[voicingIndex] || [];
    
    // Handle note toggle
    const toggleNote = (note) => {
        const normalized = normalizeNote(note);
        if (scaleNotes.includes(normalized)) {
            setScaleNotes(scaleNotes.filter(n => n !== normalized));
            setSelectedChordIndex(null);
            setVoicingIndex(0);
        } else {
            // Add note in chromatic order
            const newNotes = [...scaleNotes, normalized].sort((a, b) => 
                CHROMATIC_SCALE.indexOf(a) - CHROMATIC_SCALE.indexOf(b)
            );
            setScaleNotes(newNotes);
        }
    };
    
    // Handle fretboard click for scale input
    const handleFretClick = (stringIndex, fretIndex) => {
        const note = normalizeNote(FRETBOARD_NOTES[stringIndex][fretIndex]);
        toggleNote(note);
    };
    
    // Handle chord selection
    const handleChordClick = (index) => {
        if (selectedChordIndex === index) {
            setSelectedChordIndex(null);
            setVoicingIndex(0);
        } else {
            setSelectedChordIndex(index);
            setVoicingIndex(0);
        }
    };
    
    // Navigate voicings
    const nextVoicing = () => {
        if (chordVoicings.length > 0) {
            setVoicingIndex((voicingIndex + 1) % chordVoicings.length);
        }
    };
    
    const prevVoicing = () => {
        if (chordVoicings.length > 0) {
            setVoicingIndex((voicingIndex - 1 + chordVoicings.length) % chordVoicings.length);
        }
    };
    
    const resetVoicing = () => {
        setVoicingIndex(0);
    };
    
    // Rotate scale root (shift notes left or right)
    const rotateScale = (dir) => {
        if (scaleNotes.length < 2) return;
        let rotated;
        if (dir === 'right') {
            // Move first note to end — next note becomes root
            rotated = [...scaleNotes.slice(1), scaleNotes[0]];
        } else {
            // Move last note to front — previous note becomes root
            rotated = [scaleNotes[scaleNotes.length - 1], ...scaleNotes.slice(0, -1)];
        }
        setScaleNotes(rotated);
        setSelectedChordIndex(null);
        setVoicingIndex(0);
    };

    // Clear scale
    const clearScale = () => {
        setScaleNotes([]);
        setSelectedChordIndex(null);
        setVoicingIndex(0);
    };
    
    // Check if a fret is in scale
    const isInScale = (stringIndex, fretIndex) => {
        return scalePositions.some(p => 
            p.stringIndex === stringIndex && p.fretIndex === fretIndex
        );
    };
    
    // Check if a fret is the scale root (first note)
    const isScaleRoot = (stringIndex, fretIndex) => {
        if (scaleNotes.length === 0) return false;
        const note = normalizeNote(FRETBOARD_NOTES[stringIndex][fretIndex]);
        return note === scaleNotes[0];
    };
    
    // Check if a fret is in the current voicing
    const isInVoicing = (stringIndex, fretIndex) => {
        return currentVoicing.some(p => 
            p.stringIndex === stringIndex && p.fretIndex === fretIndex
        );
    };
    
    // Check if a fret is the chord root in the voicing
    const isChordRoot = (stringIndex, fretIndex) => {
        if (!scaleChords[selectedChordIndex]) return false;
        const chordRoot = scaleChords[selectedChordIndex].root;
        const note = normalizeNote(FRETBOARD_NOTES[stringIndex][fretIndex]);
        return isInVoicing(stringIndex, fretIndex) && note === chordRoot;
    };
    
    // Get fret class names
    const getFretClass = (stringIndex, fretIndex) => {
        const classes = ['fret'];
        
        if (isInScale(stringIndex, fretIndex)) {
            classes.push('in-scale');
            if (isScaleRoot(stringIndex, fretIndex)) {
                classes.push('scale-root');
            }
        }
        
        if (isInVoicing(stringIndex, fretIndex)) {
            classes.push('in-voicing');
            if (isChordRoot(stringIndex, fretIndex)) {
                classes.push('chord-root');
            }
        }
        
        return classes.join(' ');
    };
    
    // Extension labels
    const extensionLabels = {
        3: 'Triads',
        4: '7ths',
        5: '9ths',
        6: '11ths',
        7: '13ths'
    };

    return (
        <div className="scale-explorer">
            {/* Header */}
            <div className="app-header">
                <h1 className="app-title">Scale Explorer</h1>
            </div>
            
            {/* Note selector */}
            <div className="note-input">
                <button
                    className="rotate-btn"
                    onClick={() => rotateScale('left')}
                    disabled={scaleNotes.length < 2}
                    title="Rotate root left"
                ><ChevronLeft size={18} strokeWidth={2} /></button>
                <div className="note-selector">
                    {(() => {
                        const rootIdx = scaleNotes.length > 0 ? CHROMATIC_SCALE.indexOf(scaleNotes[0]) : 0;
                        const rotated = [...CHROMATIC_SCALE.slice(rootIdx), ...CHROMATIC_SCALE.slice(0, rootIdx)];
                        return rotated.map(note => (
                            <button
                                key={note}
                                className={`note-btn ${scaleNotes.includes(note) ? 'selected' : ''} ${scaleNotes.length > 0 && scaleNotes[0] === note ? 'root' : ''}`}
                                onClick={() => toggleNote(note)}
                            >
                                {note}
                            </button>
                        ));
                    })()}
                </div>
                <button
                    className="rotate-btn"
                    onClick={() => rotateScale('right')}
                    disabled={scaleNotes.length < 2}
                    title="Rotate root right"
                ><ChevronRight size={18} strokeWidth={2} /></button>
                {scaleNotes.length > 0 && (
                    <button className="clear-btn" onClick={clearScale}>Clear</button>
                )}
            </div>

            {/* Extension selector */}
            {scaleNotes.length >= 3 && (
                <div className="extension-controls">
                    <span className="extension-label">Extension:</span>
                    <div className="extension-buttons">
                        {[3, 4, 5, 6, 7].map(level => (
                            <button
                                key={level}
                                className={`ext-btn ${extensionLevel === level ? 'active' : ''}`}
                                onClick={() => {
                                    setExtensionLevel(level);
                                    setSelectedChordIndex(null);
                                    setVoicingIndex(0);
                                }}
                            >
                                {extensionLabels[level]}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Chord cycle */}
            {scaleChords.length > 0 && (
                <div className="chord-cycle">
                    {scaleChords.map((chord, index) => (
                        <div 
                            key={index}
                            className={`chord-card ${selectedChordIndex === index ? 'selected' : ''}`}
                            onClick={() => handleChordClick(index)}
                        >
                            <div className="chord-numeral">
                                {getRomanNumeral(chord.scaleDegree, chord.quality)}
                            </div>
                            <div className="chord-notes-small">
                                {chord.notes.join('-')}
                            </div>
                        </div>
                    ))}
                </div>
            )}
            
            {/* Voicing controls */}
            {selectedChordIndex !== null && chordVoicings.length > 0 && (
                <div className="voicing-controls">
                    <button className="nav-btn" onClick={prevVoicing}>Previous</button>
                    <button className="nav-btn reset-btn" onClick={resetVoicing}>Reset</button>
                    <button className="nav-btn" onClick={nextVoicing}>Next</button>
                </div>
            )}
            
            {/* Voicing info */}
            {selectedChordIndex !== null && chordVoicings.length > 0 && (
                <div className="voicing-info">
                    <span className="voicing-count">
                        Voicing {voicingIndex + 1} of {chordVoicings.length}
                    </span>
                </div>
            )}
            
            {/* Fretboard */}
            <div className="fretboard">
                {FRETBOARD_NOTES.map((string, stringIndex) => (
                    <div key={stringIndex} className="string">
                        {string.map((note, fretIndex) => (
                            <div
                                key={fretIndex}
                                className={getFretClass(stringIndex, fretIndex)}
                                onClick={() => handleFretClick(stringIndex, fretIndex)}
                            >
                                {(isInScale(stringIndex, fretIndex) || isInVoicing(stringIndex, fretIndex)) && (
                                    <span className="note">{normalizeNote(note)}</span>
                                )}
                            </div>
                        ))}
                    </div>
                ))}
            </div>
        </div>
    );
};

export default ScaleExplorerMode;

