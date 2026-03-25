import { useState, useCallback, useEffect } from 'react';
import { CYCLES, getNextTriadDegrees } from '../data/cycles';
import { FRETBOARD_DATA } from '../utils/fretboardData';
import { buildTriadFromDegrees } from '../data/triads';
import { calculateAllTriadsInCycle } from '../utils/cycleCalculator';
import { areEnharmonic } from '../utils/fretboardUtils';
import { getScaleDegreeNote, getScaleNotes } from '../data/scales';
import { precomputeAllTriadPositionsWithConfig } from '../utils/precomputeTriadPositions';
import { getTriadName, formatNotes } from '../utils/triadUtils';

/**
 * Shared fretboard state and logic for all modes
 */
export function useFretboardBase({ config, cycle, direction, onPositionChange }) {
  const [highlightedPositions, setHighlightedPositions] = useState([]);
  const [selectedPositions, setSelectedPositions] = useState([]);
  const [currentPosition, setCurrentPosition] = useState(null);
  const [currentDegrees, setCurrentDegrees] = useState([1, 3, 5]);
  const [currentStringSet, setCurrentStringSet] = useState([5, 4, 3]);
  const [positionHistory, setPositionHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [allTriadsInCycle, setAllTriadsInCycle] = useState([]);
  const [isSelectingInitial, setIsSelectingInitial] = useState(true);
  const [initialPosition, setInitialPosition] = useState(null);
  const [precomputedPositions, setPrecomputedPositions] = useState({});

  // Calculate all triads in cycle when config/cycle changes
  useEffect(() => {
    if (!config || !cycle || !CYCLES[cycle]) {
      setAllTriadsInCycle([]);
      setHighlightedPositions([]);
      return;
    }

    // Generate all triads in the cycle
    const triads = calculateAllTriadsInCycle(config, CYCLES[cycle], 7);
    setAllTriadsInCycle(triads);

    // Collect all notes from all triads to highlight
    const allNotes = new Set();
    triads.forEach(triad => {
      triad.notes.forEach(note => allNotes.add(note));
    });

    // Find all positions of these notes on the fretboard
    const positions = [];
    for (let stringIndex = 0; stringIndex < FRETBOARD_DATA.length; stringIndex++) {
      for (let fret = 0; fret < FRETBOARD_DATA[stringIndex].length; fret++) {
        const note = FRETBOARD_DATA[stringIndex][fret];
        if (allNotes.has(note)) {
          positions.push({ string: stringIndex, fret, note });
        }
      }
    }

    setHighlightedPositions(positions);
    setIsSelectingInitial(true);
    setSelectedPositions([]);
    setCurrentPosition(null);
    setPositionHistory([]);
    setHistoryIndex(-1);
    setInitialPosition(null);
  }, [config, cycle]);

  // Filter highlighted positions based on selected notes
  useEffect(() => {
    if (!isSelectingInitial || allTriadsInCycle.length === 0) return;
    
    let validNotes = new Set();
    
    if (selectedPositions.length === 0) {
      allTriadsInCycle.forEach(triad => {
        triad.notes.forEach(note => validNotes.add(note));
      });
    } else if (selectedPositions.length === 1) {
      const selectedNote = selectedPositions[0].note;
      allTriadsInCycle.forEach(triad => {
        const hasNote = triad.notes.some(note => 
          note === selectedNote || areEnharmonic(note, selectedNote)
        );
        if (hasNote) {
          triad.notes.forEach(note => validNotes.add(note));
        }
      });
    } else if (selectedPositions.length === 2) {
      const selectedNotes = selectedPositions.map(p => p.note);
      
      allTriadsInCycle.forEach(triad => {
        const triadNotes = triad.notes;
        const hasFirstNote = triadNotes.some(note => 
          note === selectedNotes[0] || areEnharmonic(note, selectedNotes[0])
        );
        const hasSecondNote = triadNotes.some(note => 
          note === selectedNotes[1] || areEnharmonic(note, selectedNotes[1])
        );
        
        if (hasFirstNote && hasSecondNote) {
          triadNotes.forEach(note => {
            const isSelected = selectedNotes.some(selectedNote => 
              note === selectedNote || areEnharmonic(note, selectedNote)
            );
            if (!isSelected) {
              validNotes.add(note);
            }
          });
        }
      });
    }
    
    // Find all positions of valid notes on the fretboard, filtered by position constraints
    const positions = [];
    const selectedStrings = new Set(selectedPositions.map(p => p.string));
    const selectedFrets = selectedPositions.map(p => p.fret);
    
    const seventhDegreeNote = config ? getScaleDegreeNote(config.root, config.scaleType, 7) : null;
    
    const adjacentStrings = new Set();
    if (selectedPositions.length > 0) {
      selectedPositions.forEach(pos => {
        const stringIndex = pos.string;
        if (stringIndex > 0) {
          adjacentStrings.add(stringIndex - 1);
        }
        if (stringIndex < FRETBOARD_DATA.length - 1) {
          adjacentStrings.add(stringIndex + 1);
        }
      });
    }
    
    for (let stringIndex = 0; stringIndex < FRETBOARD_DATA.length; stringIndex++) {
      if (selectedPositions.length > 0) {
        if (selectedStrings.has(stringIndex)) {
          continue;
        }
        if (!adjacentStrings.has(stringIndex)) {
          continue;
        }
      }
      
      for (let fret = 0; fret < FRETBOARD_DATA[stringIndex].length; fret++) {
        const note = FRETBOARD_DATA[stringIndex][fret];
        if (!validNotes.has(note)) {
          continue;
        }
        
        if (selectedPositions.length > 0) {
          const allSelectedNotes = selectedPositions.map(p => p.note);
          const allNotesInTriad = [...allSelectedNotes, note];
          const isDiminishedTriad = seventhDegreeNote && allNotesInTriad.some(n => 
            n === seventhDegreeNote || areEnharmonic(n, seventhDegreeNote)
          );
          
          const allowedSpan = isDiminishedTriad ? 5 : 4;
          
          const allFrets = [...selectedFrets, fret];
          const minFretWithNew = Math.min(...allFrets);
          const maxFretWithNew = Math.max(...allFrets);
          const totalSpan = isDiminishedTriad ? (maxFretWithNew - minFretWithNew + 1) : (maxFretWithNew - minFretWithNew);
          
          if (totalSpan > allowedSpan) {
            continue;
          }
        }
        
        positions.push({ string: stringIndex, fret, note });
      }
    }
    
    setHighlightedPositions(positions);
  }, [selectedPositions, isSelectingInitial, allTriadsInCycle, config]);

  // Handle fret click for initial position selection
  const handleFretClick = useCallback((stringIndex, fret, note) => {
    if (!isSelectingInitial) return;

    const position = { string: stringIndex, fret, note };
    const existingIndex = selectedPositions.findIndex(
      p => p.string === stringIndex && p.fret === fret
    );

    if (existingIndex >= 0) {
      const newSelected = selectedPositions.filter((_, i) => i !== existingIndex);
      setSelectedPositions(newSelected);
    } else {
      if (selectedPositions.length < 3) {
        setSelectedPositions([...selectedPositions, position]);
      }
    }
  }, [isSelectingInitial, selectedPositions]);

  // Initialize position when 3 notes are selected
  useEffect(() => {
    if (selectedPositions.length === 3 && isSelectingInitial && allTriadsInCycle.length > 0) {
      const selectedNotes = selectedPositions.map(p => p.note).sort();
      
      const matchingTriad = allTriadsInCycle.find(triad => {
        const triadNotes = [...triad.notes].sort();
        return JSON.stringify(triadNotes) === JSON.stringify(selectedNotes);
      });
      
      if (matchingTriad) {
        const seventhDegreeNote = config ? getScaleDegreeNote(config.root, config.scaleType, 7) : null;
        const isDiminishedTriad = seventhDegreeNote && selectedNotes.some(n => 
          n === seventhDegreeNote || areEnharmonic(n, seventhDegreeNote)
        );
        
        const selectedFrets = selectedPositions.map(p => p.fret);
        const minFret = Math.min(...selectedFrets);
        const maxFret = Math.max(...selectedFrets);
        const totalSpan = isDiminishedTriad ? (maxFret - minFret + 1) : (maxFret - minFret);
        const allowedSpan = isDiminishedTriad ? 5 : 4;
        
        if (totalSpan > allowedSpan) {
          setSelectedPositions(selectedPositions.slice(0, 2));
          return;
        }
        
        const strings = selectedPositions.map(p => p.string).sort((a, b) => b - a);
        const initialPos = {
          positions: selectedPositions,
          stringSet: strings,
          degrees: matchingTriad.degrees,
          notes: matchingTriad.notes
        };
        
        setCurrentPosition(selectedPositions);
        setCurrentDegrees(matchingTriad.degrees);
        setCurrentStringSet(strings);
        setInitialPosition(initialPos);
        
        const precomputed = precomputeAllTriadPositionsWithConfig(allTriadsInCycle, FRETBOARD_DATA, config);
        setPrecomputedPositions(precomputed);
        
        setPositionHistory([initialPos]);
        setHistoryIndex(0);
        setIsSelectingInitial(false);
        
        if (onPositionChange) {
          onPositionChange({
            canGoNext: true,
            canGoPrevious: false
          });
        }
      }
    }
  }, [selectedPositions, isSelectingInitial, allTriadsInCycle, onPositionChange, config]);

  // Go to previous position in history
  const goToPrevious = useCallback(() => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      const prevPosition = positionHistory[newIndex];
      
      setCurrentPosition(prevPosition.positions);
      setCurrentDegrees(prevPosition.degrees);
      setCurrentStringSet(prevPosition.stringSet);
      setHistoryIndex(newIndex);
      
      if (onPositionChange) {
        onPositionChange({
          canGoNext: true,
          canGoPrevious: newIndex > 0
        });
      }
    }
  }, [historyIndex, positionHistory, onPositionChange]);

  // Reset to initial state
  const reset = useCallback(() => {
    setIsSelectingInitial(true);
    setSelectedPositions([]);
    setCurrentPosition(null);
    setPositionHistory([]);
    setHistoryIndex(-1);
    setInitialPosition(null);
    setPrecomputedPositions({});
    
    if (allTriadsInCycle.length > 0) {
      const allNotes = new Set();
      allTriadsInCycle.forEach(triad => {
        triad.notes.forEach(note => allNotes.add(note));
      });
      
      const positions = [];
      for (let stringIndex = 0; stringIndex < FRETBOARD_DATA.length; stringIndex++) {
        for (let fret = 0; fret < FRETBOARD_DATA[stringIndex].length; fret++) {
          const note = FRETBOARD_DATA[stringIndex][fret];
          if (allNotes.has(note)) {
            positions.push({ string: stringIndex, fret, note });
          }
        }
      }
      setHighlightedPositions(positions);
    }
    
    if (onPositionChange) {
      onPositionChange({
        canGoNext: false,
        canGoPrevious: false
      });
    }
  }, [allTriadsInCycle, onPositionChange]);

  // Get current and next triad info
  const currentTriadNotes = currentDegrees && config 
    ? buildTriadFromDegrees(currentDegrees, config.root, config.scaleType)
    : [];
  const currentTriadName = currentDegrees && config
    ? getTriadName(currentDegrees, config.root, config.scaleType)
    : '';

  let nextTriadNotes = [];
  let nextTriadName = '';
  if (currentDegrees && config && cycle && CYCLES[cycle] && !isSelectingInitial) {
    const nextDegrees = getNextTriadDegrees(currentDegrees, CYCLES[cycle]);
    nextTriadNotes = buildTriadFromDegrees(nextDegrees, config.root, config.scaleType);
    nextTriadName = getTriadName(nextDegrees, config.root, config.scaleType);
  }

  return {
    // State
    highlightedPositions,
    setHighlightedPositions,
    selectedPositions,
    setSelectedPositions,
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
    precomputedPositions,
    setPrecomputedPositions,
    
    // Computed values
    currentTriadNotes,
    currentTriadName,
    nextTriadNotes,
    nextTriadName,
    
    // Actions
    handleFretClick,
    goToPrevious,
    reset,
    
    // Constants
    FRETBOARD_DATA
  };
}

export { FRETBOARD_DATA, CYCLES, getNextTriadDegrees, buildTriadFromDegrees, areEnharmonic, getScaleDegreeNote, getScaleNotes, getTriadName, formatNotes };

