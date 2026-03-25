import { useEffect, useState, useCallback } from "react";
import String from "./string.jsx";
import "./fretboard.css";
import { CYCLES, getNextTriadDegrees } from "../data/cycles";
import { FRETBOARD_DATA } from "../utils/fretboardData";
import { getNextChordPosition } from "../utils/chordProgression";
import { getTriadName, formatNotes } from "../utils/triadUtils";
import { buildTriadFromDegrees } from "../data/triads";
import { calculateAllTriadsInCycle } from "../utils/cycleCalculator";
import { areEnharmonic } from "../utils/fretboardUtils";
import { getScaleDegreeNote, getScaleNotes } from "../data/scales";
import { precomputeAllTriadPositionsWithConfig } from "../utils/precomputeTriadPositions";


export default function Fretboard({ config, cycle, direction, approachMode, onPositionChange, progression, progressionStarted }) {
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
  
  // Neck Area mode state
  const [neckArea, setNeckArea] = useState(null); // {minString, maxString, minFret, maxFret}
  const [isDrawingArea, setIsDrawingArea] = useState(false);
  const [drawStart, setDrawStart] = useState(null); // {string, fret}
  const [areaHighlightedPositions, setAreaHighlightedPositions] = useState([]);
  const [neckAreaNotesArray, setNeckAreaNotesArray] = useState([]); // 2D array of notes (x for non-scale)
  const [neckAreaFretsArray, setNeckAreaFretsArray] = useState([]); // 2D array of frets (x for non-scale)
  const [isSelectingNeckAreaTriad, setIsSelectingNeckAreaTriad] = useState(false);
  const [neckAreaSelectedPositions, setNeckAreaSelectedPositions] = useState([]);
  
  // Suggestions mode state
  const [suggestedTriads, setSuggestedTriads] = useState([]); // Array of {positions, stringSet, colorIndex, avgFret}
  const [isSelectingSuggestion, setIsSelectingSuggestion] = useState(false);

  // Progression mode state
  const [progressionIndex, setProgressionIndex] = useState(0);
  const [progressionSuggestions, setProgressionSuggestions] = useState([]);
  const [isSelectingProgressionChord, setIsSelectingProgressionChord] = useState(false);
  const [progressionSelectedPositions, setProgressionSelectedPositions] = useState([]); // Manual selection
  const [progressionHighlightedNotes, setProgressionHighlightedNotes] = useState([]); // All valid note positions

  const arrayFretboard = FRETBOARD_DATA;

  // Calculate all triads in cycle when config/cycle changes
  useEffect(() => {
    // Skip cycle-based highlighting in progression mode
    if (approachMode === 'progression') {
      return;
    }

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
    setInitialPosition(null); // Reset initial position when config/cycle changes
  }, [config, cycle, approachMode]);
  
  // Filter highlighted positions based on selected notes
  useEffect(() => {
    if (!isSelectingInitial || allTriadsInCycle.length === 0) return;
    
    let validNotes = new Set();
    
    if (selectedPositions.length === 0) {
      // No selection yet - show all notes from all triads
      allTriadsInCycle.forEach(triad => {
        triad.notes.forEach(note => validNotes.add(note));
      });
    } else if (selectedPositions.length === 1) {
      // One note selected - find all triads containing this note
      const selectedNote = selectedPositions[0].note;
      allTriadsInCycle.forEach(triad => {
        // Check if triad contains the selected note (with enharmonic support)
        const hasNote = triad.notes.some(note => 
          note === selectedNote || areEnharmonic(note, selectedNote)
        );
        if (hasNote) {
          // Include all notes from triads that contain the selected note
          triad.notes.forEach(note => validNotes.add(note));
        }
      });
    } else if (selectedPositions.length === 2) {
      // Two notes selected - find triads containing BOTH notes (exact match)
      const selectedNotes = selectedPositions.map(p => p.note);
      const selectedNotesSet = new Set(selectedNotes);
      
      allTriadsInCycle.forEach(triad => {
        const triadNotes = triad.notes;
        // Check if BOTH selected notes are in this triad (with enharmonic support)
        const hasFirstNote = triadNotes.some(note => 
          note === selectedNotes[0] || areEnharmonic(note, selectedNotes[0])
        );
        const hasSecondNote = triadNotes.some(note => 
          note === selectedNotes[1] || areEnharmonic(note, selectedNotes[1])
        );
        
        if (hasFirstNote && hasSecondNote) {
          // Only include notes from triads that contain BOTH selected notes
          // BUT exclude the already selected notes to avoid showing dyads with repetition
          triadNotes.forEach(note => {
            // Only add notes that are NOT already selected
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
    
    // Check if 7th scale degree is involved (for diminished triads - need 5-fret total span)
    // We'll check this for each candidate note when filtering
    const seventhDegreeNote = config ? getScaleDegreeNote(config.root, config.scaleType, 7) : null;
    
    // Find adjacent strings (strings next to selected strings, but not the selected strings themselves)
    const adjacentStrings = new Set();
    if (selectedPositions.length > 0) {
      selectedPositions.forEach(pos => {
        const stringIndex = pos.string;
        // Add adjacent strings (one above and one below)
        if (stringIndex > 0) {
          adjacentStrings.add(stringIndex - 1);
        }
        if (stringIndex < FRETBOARD_DATA.length - 1) {
          adjacentStrings.add(stringIndex + 1);
        }
      });
    }
    
    for (let stringIndex = 0; stringIndex < FRETBOARD_DATA.length; stringIndex++) {
      // If we have selected positions, only show notes on adjacent strings (not on selected strings)
      if (selectedPositions.length > 0) {
        // Skip strings that are already selected
        if (selectedStrings.has(stringIndex)) {
          continue;
        }
        // Only show notes on adjacent strings
        if (!adjacentStrings.has(stringIndex)) {
          continue;
        }
      }
      
      for (let fret = 0; fret < FRETBOARD_DATA[stringIndex].length; fret++) {
        const note = FRETBOARD_DATA[stringIndex][fret];
        if (!validNotes.has(note)) {
          continue;
        }
        
        // Filter by total fret span - check actual span when this note is added
        if (selectedPositions.length > 0) {
          // Check if this triad would be diminished (contains 7th degree)
          const allSelectedNotes = selectedPositions.map(p => p.note);
          const allNotesInTriad = [...allSelectedNotes, note];
          const isDiminishedTriad = seventhDegreeNote && allNotesInTriad.some(n => 
            n === seventhDegreeNote || areEnharmonic(n, seventhDegreeNote)
          );
          
          // Determine allowed span: 5 for diminished, 2 for normal
          const allowedSpan = isDiminishedTriad ? 5 : 4;
          
          // Calculate what the total span would be if we add this note
          const allFrets = [...selectedFrets, fret];
          const minFretWithNew = Math.min(...allFrets);
          const maxFretWithNew = Math.max(...allFrets);
          // Use inclusive span for diminished triads, exclusive for normal triads
          const totalSpan = isDiminishedTriad ? (maxFretWithNew - minFretWithNew + 1) : (maxFretWithNew - minFretWithNew);
          
          // Debug logging
          if (isDiminishedTriad) {
            console.log('🎯 Fret span check (diminished):', {
              selectedFrets,
              candidateFret: fret,
              allFrets,
              minFret: minFretWithNew,
              maxFret: maxFretWithNew,
              totalSpan,
              allowedSpan,
              notes: allNotesInTriad,
              willInclude: totalSpan <= allowedSpan
            });
          }
          
          // Check if total span exceeds limit (must be strictly <= allowedSpan)
          // For diminished: max 5 frets (reject 6+), for normal: max 2 frets (reject 3+)
          if (totalSpan > allowedSpan) {
            if (isDiminishedTriad) {
              console.log('❌ Rejected - span too large:', { totalSpan, allowedSpan, fret, note });
            }
            continue;
          }
          
          if (isDiminishedTriad && totalSpan === allowedSpan) {
            console.log('✅ Accepted - exact limit:', { totalSpan, allowedSpan, fret, note });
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
      // Deselect
      const newSelected = selectedPositions.filter((_, i) => i !== existingIndex);
      setSelectedPositions(newSelected);
    } else {
      // Determine max notes based on mode
      let maxNotes = 3; // Default for triads
      if (approachMode === 'progression' && progression.length > 0) {
        maxNotes = progression[0].voiceCount;
      }

      // Select (up to maxNotes)
      if (selectedPositions.length < maxNotes) {
        setSelectedPositions([...selectedPositions, position]);
      }
    }
  }, [isSelectingInitial, selectedPositions, approachMode, progression]);
  
  // Initialize position when 3 notes are selected
  useEffect(() => {
    if (selectedPositions.length === 3 && isSelectingInitial && allTriadsInCycle.length > 0) {
      // Find which triad these notes belong to
      const selectedNotes = selectedPositions.map(p => p.note).sort();
      
      // Find matching triad
      const matchingTriad = allTriadsInCycle.find(triad => {
        const triadNotes = [...triad.notes].sort();
        return JSON.stringify(triadNotes) === JSON.stringify(selectedNotes);
      });
      
      if (matchingTriad) {
        // Check if this is a diminished triad (contains 7th degree)
        const seventhDegreeNote = config ? getScaleDegreeNote(config.root, config.scaleType, 7) : null;
        const isDiminishedTriad = seventhDegreeNote && selectedNotes.some(n => 
          n === seventhDegreeNote || areEnharmonic(n, seventhDegreeNote)
        );
        
        // Validate fret span - check if the triad exceeds allowed span
        const selectedFrets = selectedPositions.map(p => p.fret);
        const minFret = Math.min(...selectedFrets);
        const maxFret = Math.max(...selectedFrets);
        // Use inclusive span for diminished triads, exclusive for normal triads
        const totalSpan = isDiminishedTriad ? (maxFret - minFret + 1) : (maxFret - minFret);
        
        // Allowed span: 5 for diminished, 2 for normal
        const allowedSpan = isDiminishedTriad ? 5 : 4;
        
        console.log('🔍 Final triad validation:', {
          selectedFrets,
          minFret,
          maxFret,
          totalSpan,
          allowedSpan,
          isDiminishedTriad,
          notes: selectedNotes,
          seventhDegreeNote
        });
        
        // Reject if span exceeds limit
        if (totalSpan > allowedSpan) {
          console.log('❌ Triad rejected - span too large:', { totalSpan, allowedSpan });
          // Remove the last selected position to allow user to try again
          setSelectedPositions(selectedPositions.slice(0, 2));
          return;
        }
        
        // Set initial position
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
        setInitialPosition(initialPos); // Store for looping
        
        // Pre-compute all positions for all triads in the cycle
        const precomputed = precomputeAllTriadPositionsWithConfig(allTriadsInCycle, FRETBOARD_DATA, config);
        setPrecomputedPositions(precomputed);
        
        console.log('✅ Pre-computed all triad positions:', {
          totalTriads: Object.keys(precomputed).length,
          positionsPerTriad: Object.values(precomputed).map(t => t.allPositions.length)
        });
        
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

  // Initialize position for progression mode
  useEffect(() => {
    if (approachMode !== 'progression' || !isSelectingInitial || progression.length === 0) return;

    const firstChord = progression[0];
    const requiredNotes = firstChord.voiceCount;

    if (selectedPositions.length === requiredNotes) {
      // Validate that selected notes match the first chord
      const selectedNotes = selectedPositions.map(p => p.note);
      const chordNotes = firstChord.notes;

      // Check if all chord notes are present
      const allNotesPresent = chordNotes.every(chordNote =>
        selectedNotes.some(selNote => selNote === chordNote || areEnharmonic(selNote, chordNote))
      );

      if (!allNotesPresent) {
        console.log('❌ Selected notes do not match first chord:', {
          selected: selectedNotes,
          required: chordNotes
        });
        setSelectedPositions(selectedPositions.slice(0, requiredNotes - 1));
        return;
      }

      // Validate fret span
      const selectedFrets = selectedPositions.map(p => p.fret);
      const minFret = Math.min(...selectedFrets);
      const maxFret = Math.max(...selectedFrets);
      const totalSpan = maxFret - minFret;
      const allowedSpan = requiredNotes <= 3 ? 4 : (requiredNotes === 4 ? 5 : 6);

      if (totalSpan > allowedSpan) {
        console.log('❌ Chord rejected - span too large:', { totalSpan, allowedSpan });
        setSelectedPositions(selectedPositions.slice(0, requiredNotes - 1));
        return;
      }

      // Set initial position
      const strings = selectedPositions.map(p => p.string).sort((a, b) => b - a);
      const initialPos = {
        positions: selectedPositions,
        stringSet: strings,
        chordIndex: 0
      };

      setCurrentPosition(selectedPositions);
      setCurrentStringSet(strings);
      setInitialPosition(initialPos);
      setPositionHistory([initialPos]);
      setHistoryIndex(0);
      setIsSelectingInitial(false);
      setProgressionIndex(0);

      console.log('✅ Progression initialized:', {
        chord: firstChord.originalSymbol,
        notes: firstChord.notes,
        positions: selectedPositions.map(p => `S${p.string}F${p.fret}`)
      });

      if (onPositionChange) {
        onPositionChange({
          canGoNext: progression.length > 1,
          canGoPrevious: false
        });
      }
    }
  }, [selectedPositions, isSelectingInitial, approachMode, progression, onPositionChange]);

  // Update highlighted positions when neck area changes (Neck Area mode)
  useEffect(() => {
    if (approachMode !== 'neckArea' || !neckArea || !config) return;
    
    const scaleNotes = getScaleNotes(config.root, config.scaleType);
    const scaleNotesSet = new Set(scaleNotes);
    
    const positions = [];
    
    // Build 2D arrays for the selected area
    // notesArray: scale notes kept, non-scale replaced with 'x'
    // fretsArray: fret numbers for scale notes, non-scale replaced with 'x'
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
    
    // Enable triad selection mode once area is defined
    if (!isDrawingArea && notesArray.length > 0) {
      setIsSelectingNeckAreaTriad(true);
    }
    
    // Log the 2D arrays to console
    console.log('🎸 Neck Area Notes Array (scale notes only, x = non-scale):');
    console.log('Strings:', neckArea.minString, 'to', neckArea.maxString);
    console.log('Frets:', neckArea.minFret, 'to', neckArea.maxFret);
    console.table(notesArray.map((row, idx) => {
      const rowObj = {};
      row.forEach((note, fretIdx) => {
        rowObj[`F${neckArea.minFret + fretIdx}`] = note;
      });
      rowObj['String'] = neckArea.minString + idx;
      return rowObj;
    }));
    
    console.log('🎸 Neck Area Frets Array (fret numbers for scale notes, x = non-scale):');
    console.table(fretsArray.map((row, idx) => {
      const rowObj = {};
      row.forEach((fret, fretIdx) => {
        rowObj[`F${neckArea.minFret + fretIdx}`] = fret;
      });
      rowObj['String'] = neckArea.minString + idx;
      return rowObj;
    }));
    
    console.log('📊 Raw Arrays:');
    console.log('notesArray:', notesArray);
    console.log('fretsArray:', fretsArray);
  }, [neckArea, config, approachMode, isDrawingArea]);

  // Reset neck area when switching modes
  useEffect(() => {
    if (approachMode !== 'neckArea') {
      setNeckArea(null);
      setAreaHighlightedPositions([]);
      setIsDrawingArea(false);
      setDrawStart(null);
      setNeckAreaNotesArray([]);
      setNeckAreaFretsArray([]);
      setIsSelectingNeckAreaTriad(false);
      setNeckAreaSelectedPositions([]);
    }
    // Reset suggestions mode state
    if (approachMode !== 'suggestions') {
      setSuggestedTriads([]);
      setIsSelectingSuggestion(false);
    }
  }, [approachMode]);

  // Calculate suggestions when in suggestions mode and we have a current position
  const calculateSuggestions = useCallback(() => {
    if (!currentPosition || !currentDegrees || !config || !cycle || !CYCLES[cycle]) {
      return [];
    }
    
    const nextDegrees = getNextTriadDegrees(currentDegrees, CYCLES[cycle]);
    const nextNotes = buildTriadFromDegrees(nextDegrees, config.root, config.scaleType);
    
    // Check if next triad is diminished (contains 7th scale degree)
    const seventhDegreeNote = getScaleDegreeNote(config.root, config.scaleType, 7);
    const isDiminished = nextNotes.some(note =>
      note === seventhDegreeNote || areEnharmonic(note, seventhDegreeNote)
    );
    const maxSpan = isDiminished ? 5 : 4;
    
    const allStringSets = [[2, 1, 0], [3, 2, 1], [4, 3, 2], [5, 4, 3]];
    const suggestions = [];
    let colorIndex = 0;
    
    // Find current string set index
    const currentSetIndex = allStringSets.findIndex(set => 
      JSON.stringify(set) === JSON.stringify(currentStringSet)
    );
    
    // Determine which string sets to search based on direction
    let stringSetsToSearch;
    if (direction === 'descending') {
      // Current set + lower pitch sets (higher index)
      stringSetsToSearch = allStringSets.slice(currentSetIndex);
    } else {
      // Current set + higher pitch sets (lower index)
      stringSetsToSearch = allStringSets.slice(0, currentSetIndex + 1).reverse();
    }
    
    // Get current average fret for direction filtering
    const currentAvgFret = currentPosition.reduce((sum, p) => sum + p.fret, 0) / currentPosition.length;
    
    for (const stringSet of stringSetsToSearch) {
      const [str1, str2, str3] = stringSet;
      const isCurrentSet = JSON.stringify(stringSet) === JSON.stringify(currentStringSet);
      
      // Find all positions for each note on each string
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
      
      // Try all combinations
      for (const pos1 of str1Positions) {
        for (const pos2 of str2Positions) {
          for (const pos3 of str3Positions) {
            // Check that we have all 3 different notes of the triad
            const usedNotes = [pos1.note, pos2.note, pos3.note];
            const uniqueNotes = new Set(usedNotes.map(n => {
              for (const tn of nextNotes) {
                if (n === tn || areEnharmonic(n, tn)) return tn;
              }
              return n;
            }));
            
            if (uniqueNotes.size !== 3) continue;
            
            // Check fret span
            const frets = [pos1.fret, pos2.fret, pos3.fret];
            const minFret = Math.min(...frets);
            const maxFret = Math.max(...frets);
            const span = maxFret - minFret;
            
            if (span > maxSpan) continue;
            
            // Direction filter - only include positions in the correct direction
            const avgFret = (pos1.fret + pos2.fret + pos3.fret) / 3;
            
            if (isCurrentSet) {
              // On current string set, must move in direction
              if (direction === 'descending' && avgFret >= currentAvgFret) continue;
              if (direction === 'ascending' && avgFret <= currentAvgFret) continue;
            }
            // On other string sets, all positions are valid (string set change implies direction)
            
            const positions = [pos1, pos2, pos3].sort((a, b) => b.string - a.string);
            
            suggestions.push({
              positions,
              stringSet,
              avgFret,
              colorIndex: colorIndex++,
              degrees: nextDegrees,
              notes: nextNotes,
              isCurrentSet
            });
          }
        }
      }
    }
    
    // Sort by average fret (ascending for ascending direction, descending for descending)
    suggestions.sort((a, b) => {
      if (direction === 'descending') {
        return b.avgFret - a.avgFret; // Highest fret first
      } else {
        return a.avgFret - b.avgFret; // Lowest fret first
      }
    });
    
    // Reassign color indices after sorting
    suggestions.forEach((s, idx) => {
      s.colorIndex = idx;
    });
    
    console.log('🎯 Calculated suggestions:', {
      nextTriad: nextNotes.join(', '),
      totalSuggestions: suggestions.length,
      suggestions: suggestions.map(s => ({
        stringSet: s.stringSet,
        frets: s.positions.map(p => p.fret),
        avgFret: s.avgFret.toFixed(2),
        colorIndex: s.colorIndex
      }))
    });
    
    return suggestions;
  }, [currentPosition, currentDegrees, currentStringSet, config, cycle, direction]);

  // Update suggestions when position changes in suggestions mode
  useEffect(() => {
    if (approachMode === 'suggestions' && currentPosition && !isSelectingInitial) {
      const newSuggestions = calculateSuggestions();
      setSuggestedTriads(newSuggestions);
      setIsSelectingSuggestion(true);
    }
  }, [approachMode, currentPosition, isSelectingInitial, calculateSuggestions]);

  // Progression mode: Reset when progression starts
  useEffect(() => {
    if (approachMode === 'progression' && progressionStarted && progression.length > 0) {
      setProgressionIndex(0);
      setCurrentPosition(null);
      setPositionHistory([]);
      setHistoryIndex(-1);
      setIsSelectingProgressionChord(true); // Enable manual selection
      setProgressionSelectedPositions([]); // Clear any previous selection
      setProgressionSuggestions([]); // No pre-computed suggestions

      // Highlight all positions of the first chord's notes on the fretboard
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
      setHighlightedPositions([]);
    }
  }, [approachMode, progressionStarted, progression]);



  // Function to find all possible triads within the neck area for given notes
  const findTriadsInNeckArea = useCallback((triadNotes, stringSet) => {
    if (!neckArea || neckAreaNotesArray.length === 0) return [];
    
    const results = [];
    const [str1, str2, str3] = stringSet;
    
    // Check if string set is within neck area
    const stringsInArea = stringSet.filter(s => s >= neckArea.minString && s <= neckArea.maxString);
    if (stringsInArea.length !== 3) return [];
    
    // Get the row indices in our arrays for these strings
    const getRowIndex = (stringNum) => stringNum - neckArea.minString;
    const getColIndex = (fretNum) => fretNum - neckArea.minFret;
    
    // For each string in the set, find positions of the required notes
    const findNotePositions = (stringNum, targetNotes) => {
      const rowIdx = getRowIndex(stringNum);
      if (rowIdx < 0 || rowIdx >= neckAreaNotesArray.length) return [];
      
      const positions = [];
      const row = neckAreaNotesArray[rowIdx];
      const fretsRow = neckAreaFretsArray[rowIdx];
      
      for (let colIdx = 0; colIdx < row.length; colIdx++) {
        const note = row[colIdx];
        if (note !== 'x' && targetNotes.some(n => n === note || areEnharmonic(n, note))) {
          positions.push({
            string: stringNum,
            fret: fretsRow[colIdx],
            note: note
          });
        }
      }
      return positions;
    };
    
    // Find all positions for each note in the triad
    const str1Positions = findNotePositions(str1, triadNotes);
    const str2Positions = findNotePositions(str2, triadNotes);
    const str3Positions = findNotePositions(str3, triadNotes);
    
    // Try all combinations
    for (const pos1 of str1Positions) {
      for (const pos2 of str2Positions) {
        for (const pos3 of str3Positions) {
          // Check that we have all 3 different notes of the triad
          const usedNotes = [pos1.note, pos2.note, pos3.note];
          const uniqueNotes = new Set(usedNotes.map(n => {
            // Normalize enharmonic equivalents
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
          const span = maxFret - minFret;
          
          // Check if 7th degree (diminished) - allow 5 frets, otherwise 4
          const seventhDegreeNote = getScaleDegreeNote(config.root, config.scaleType, 7);
          const isDiminished = triadNotes.some(n => n === seventhDegreeNote || areEnharmonic(n, seventhDegreeNote));
          const maxSpan = isDiminished ? 5 : 4;
          
          if (span <= maxSpan) {
            results.push({
              positions: [pos1, pos2, pos3].sort((a, b) => b.string - a.string),
              avgFret: (pos1.fret + pos2.fret + pos3.fret) / 3
            });
          }
        }
      }
    }
    
    return results;
  }, [neckArea, neckAreaNotesArray, neckAreaFretsArray, config]);

  // Get available string sets within the neck area
  const getStringSetsInNeckArea = useCallback(() => {
    if (!neckArea) return [];
    
    const allStringSets = [[2, 1, 0], [3, 2, 1], [4, 3, 2], [5, 4, 3]];
    return allStringSets.filter(set => 
      set.every(s => s >= neckArea.minString && s <= neckArea.maxString)
    );
  }, [neckArea]);

  // Mouse handlers for drawing neck area
  const handleAreaMouseDown = useCallback((stringIndex, fretIndex) => {
    if (approachMode !== 'neckArea') return;
    
    setIsDrawingArea(true);
    setDrawStart({ string: stringIndex, fret: fretIndex });
    setNeckArea({
      minString: stringIndex,
      maxString: stringIndex,
      minFret: fretIndex,
      maxFret: fretIndex
    });
  }, [approachMode]);

  const handleAreaMouseMove = useCallback((stringIndex, fretIndex) => {
    if (approachMode !== 'neckArea' || !isDrawingArea || !drawStart) return;
    
    setNeckArea({
      minString: Math.min(drawStart.string, stringIndex),
      maxString: Math.max(drawStart.string, stringIndex),
      minFret: Math.min(drawStart.fret, fretIndex),
      maxFret: Math.max(drawStart.fret, fretIndex)
    });
  }, [approachMode, isDrawingArea, drawStart]);

  const handleAreaMouseUp = useCallback(() => {
    if (approachMode !== 'neckArea') return;
    setIsDrawingArea(false);
  }, [approachMode]);

  // Handle neck area triad selection click
  const handleNeckAreaTriadClick = useCallback((stringIndex, fretIndex, note) => {
    if (!isSelectingNeckAreaTriad || !neckArea) return;
    
    // Check if this position is a valid scale note in the area
    const isValidPosition = areaHighlightedPositions.some(
      pos => pos.string === stringIndex && pos.fret === fretIndex
    );
    if (!isValidPosition) return;
    
    const newPosition = { string: stringIndex, fret: fretIndex, note };
    const newSelected = [...neckAreaSelectedPositions, newPosition];
    
    // Check if we already selected this position
    const alreadySelected = neckAreaSelectedPositions.some(
      pos => pos.string === stringIndex && pos.fret === fretIndex
    );
    if (alreadySelected) {
      // Deselect it
      setNeckAreaSelectedPositions(neckAreaSelectedPositions.filter(
        pos => !(pos.string === stringIndex && pos.fret === fretIndex)
      ));
      return;
    }
    
    if (newSelected.length < 3) {
      setNeckAreaSelectedPositions(newSelected);
    } else if (newSelected.length === 3) {
      // Check if it forms a valid triad
      const selectedNotes = newSelected.map(p => p.note);
      const matchingTriad = allTriadsInCycle.find(triad => {
        const triadNotesSet = new Set(triad.notes);
        return selectedNotes.every(n => 
          triadNotesSet.has(n) || [...triadNotesSet].some(tn => areEnharmonic(n, tn))
        );
      });
      
      if (matchingTriad) {
        // Valid triad selected!
        const strings = newSelected.map(p => p.string).sort((a, b) => b - a);
        const sortedPositions = newSelected.sort((a, b) => b.string - a.string);
        
        const initialPos = {
          positions: sortedPositions,
          stringSet: strings,
          degrees: matchingTriad.degrees,
          notes: matchingTriad.notes
        };
        
        setCurrentPosition(sortedPositions);
        setCurrentDegrees(matchingTriad.degrees);
        setCurrentStringSet(strings);
        setInitialPosition(initialPos);
        setIsSelectingNeckAreaTriad(false);
        setNeckAreaSelectedPositions([]); // Clear selection after confirmation
        setPositionHistory([initialPos]);
        setHistoryIndex(0);
        
        console.log('✅ Neck Area initial triad selected:', initialPos);
        console.log('🎯 Current position set to:', sortedPositions);
        
        if (onPositionChange) {
          onPositionChange({
            canGoNext: true,
            canGoPrevious: false
          });
        }
      } else {
        console.log('❌ Selected notes do not form a valid triad');
        // Reset selection
        setNeckAreaSelectedPositions([]);
      }
    }
  }, [isSelectingNeckAreaTriad, neckArea, areaHighlightedPositions, neckAreaSelectedPositions, allTriadsInCycle, onPositionChange]);

  // Handle clicking on a suggested triad position
  const handleSuggestionClick = useCallback((stringIndex, fretIndex, note) => {
    if (!isSelectingSuggestion || suggestedTriads.length === 0) return;

    // Find which suggestion contains this position
    const clickedSuggestion = suggestedTriads.find(suggestion =>
      suggestion.positions.some(pos => pos.string === stringIndex && pos.fret === fretIndex)
    );

    if (!clickedSuggestion) return;

    console.log('✅ Selected suggestion:', {
      stringSet: clickedSuggestion.stringSet,
      positions: clickedSuggestion.positions.map(p => `S${p.string}F${p.fret}`),
      avgFret: clickedSuggestion.avgFret.toFixed(2)
    });

    // Update state with the selected suggestion
    const newPos = {
      positions: clickedSuggestion.positions,
      stringSet: clickedSuggestion.stringSet,
      degrees: clickedSuggestion.degrees,
      notes: clickedSuggestion.notes
    };

    const newHistory = positionHistory.slice(0, historyIndex + 1);
    newHistory.push(newPos);

    setCurrentPosition(clickedSuggestion.positions);
    setCurrentDegrees(clickedSuggestion.degrees);
    setCurrentStringSet(clickedSuggestion.stringSet);
    setPositionHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);

    // New suggestions will be calculated by the useEffect

    if (onPositionChange) {
      onPositionChange({ canGoNext: true, canGoPrevious: true });
    }
  }, [isSelectingSuggestion, suggestedTriads, positionHistory, historyIndex, onPositionChange]);

  // Handle clicking on a progression note (manual selection)
  const handleProgressionClick = useCallback((stringIndex, fretIndex, note) => {
    if (!isSelectingProgressionChord) return;

    // Check if this position is in the highlighted notes (valid chord note)
    const isValidNote = progressionHighlightedNotes.some(
      pos => pos.string === stringIndex && pos.fret === fretIndex
    );
    if (!isValidNote) return;

    const position = { string: stringIndex, fret: fretIndex, note };

    // Check if already selected - toggle off
    const existingIndex = progressionSelectedPositions.findIndex(
      p => p.string === stringIndex && p.fret === fretIndex
    );

    if (existingIndex >= 0) {
      // Deselect
      const newSelected = progressionSelectedPositions.filter((_, i) => i !== existingIndex);
      setProgressionSelectedPositions(newSelected);
      return;
    }

    // Get current chord info
    const currentChordIndex = positionHistory.length;
    const currentChord = progression[currentChordIndex];
    if (!currentChord) return;

    const requiredNotes = currentChord.voiceCount;

    // Check if we can add more notes
    if (progressionSelectedPositions.length >= requiredNotes) return;

    // Check string constraint - can't select same string twice
    if (progressionSelectedPositions.some(p => p.string === stringIndex)) return;

    // Add the new position
    const newSelected = [...progressionSelectedPositions, position];
    setProgressionSelectedPositions(newSelected);

    // Check if we have all notes selected
    if (newSelected.length === requiredNotes) {
      // Validate fret span
      const selectedFrets = newSelected.map(p => p.fret);
      const minFret = Math.min(...selectedFrets);
      const maxFret = Math.max(...selectedFrets);
      const totalSpan = maxFret - minFret;
      const allowedSpan = requiredNotes <= 3 ? 4 : (requiredNotes === 4 ? 5 : 6);

      if (totalSpan > allowedSpan) {
        // Span too large - remove last selection
        setProgressionSelectedPositions(newSelected.slice(0, -1));
        return;
      }

      // Valid selection - confirm the chord position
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

      // Check if all positions are now established
      const allPositionsEstablished = newHistory.length === progression.length;

      if (allPositionsEstablished) {
        // Done selecting - clear highlights
        setProgressionHighlightedNotes([]);
        setIsSelectingProgressionChord(false);
      } else {
        // Move to next chord - highlight its notes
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
        const canGoNext = allPositionsEstablished;
        const canGoPrevious = newHistory.length > 1;
        onPositionChange({ canGoNext, canGoPrevious });
      }
    }
  }, [isSelectingProgressionChord, progressionHighlightedNotes, progressionSelectedPositions, positionHistory, progression, onPositionChange]);

  // Combined click handler
  const handleFretInteraction = useCallback((stringIndex, fretIndex, note, eventType) => {
    if (approachMode === 'neckArea') {
      if (isSelectingNeckAreaTriad && !isDrawingArea && eventType === 'click') {
        // Triad selection mode - handle clicks
        handleNeckAreaTriadClick(stringIndex, fretIndex, note);
      } else if (!isSelectingNeckAreaTriad || isDrawingArea) {
        // Area drawing mode
        if (eventType === 'mousedown') {
          handleAreaMouseDown(stringIndex, fretIndex);
        } else if (eventType === 'mousemove') {
          handleAreaMouseMove(stringIndex, fretIndex);
        } else if (eventType === 'mouseup') {
          handleAreaMouseUp();
        }
      }
    } else if (approachMode === 'suggestions') {
      // Suggestions mode
      if (eventType === 'click') {
        if (isSelectingInitial) {
          // Initial triad selection - same as linear
          handleFretClick(stringIndex, fretIndex, note);
        } else if (isSelectingSuggestion) {
          // Suggestion selection
          handleSuggestionClick(stringIndex, fretIndex, note);
        }
      }
    } else if (approachMode === 'progression') {
      // Progression mode
      if (eventType === 'click') {
        if (isSelectingProgressionChord) {
          // Progression chord selection (both initial and subsequent)
          handleProgressionClick(stringIndex, fretIndex, note);
        }
      }
    } else {
      // Linear mode - use existing click handler
      if (eventType === 'click') {
        handleFretClick(stringIndex, fretIndex, note);
      }
    }
  }, [approachMode, isSelectingNeckAreaTriad, isDrawingArea, isSelectingInitial, isSelectingSuggestion, isSelectingProgressionChord, handleAreaMouseDown, handleAreaMouseMove, handleAreaMouseUp, handleFretClick, handleNeckAreaTriadClick, handleSuggestionClick, handleProgressionClick]);

  const goToNext = useCallback(() => {
    // PROGRESSION MODE - cycle through established positions
    // Only cycle if we have all positions established (positionHistory.length === progression.length)
    if (approachMode === 'progression' && positionHistory.length === progression.length) {
      const nextIndex = (progressionIndex + 1) % progression.length;
      const nextPos = positionHistory[nextIndex];

      if (nextPos) {
        setCurrentPosition(nextPos.positions);
        setCurrentStringSet(nextPos.stringSet);
        setProgressionIndex(nextIndex);
        setHistoryIndex(nextIndex);

        // Clear suggestions - we're just cycling through established positions now
        setProgressionSuggestions([]);
        setIsSelectingProgressionChord(false);

        // Keep Next always enabled for looping, Previous enabled if we have history
        if (onPositionChange) {
          onPositionChange({
            canGoNext: true,
            canGoPrevious: true,
            onNext: goToNext,
            onPrevious: goToPrevious,
            onReset: reset
          });
        }
      }
      return;
    }

    if (!currentPosition || !CYCLES[cycle]) return;

    const cycleDef = CYCLES[cycle];

    // NECK AREA MODE - custom logic
    if (approachMode === 'neckArea' && neckArea) {
      const nextDegrees = getNextTriadDegrees(currentDegrees, cycleDef);
      const nextNotes = buildTriadFromDegrees(nextDegrees, config.root, config.scaleType);
      
      console.log('🎯 Neck Area: Finding next triad:', {
        nextDegrees,
        nextNotes,
        currentStringSet
      });
      
      // Get all string sets that fit within the neck area
      const stringSetsInArea = getStringSetsInNeckArea();
      const currentAvgFret = currentPosition.reduce((sum, p) => sum + p.fret, 0) / currentPosition.length;
      
      // Try current string set first
      let allTriadsOnCurrentSet = findTriadsInNeckArea(nextNotes, currentStringSet);
      
      console.log(`🔍 Found ${allTriadsOnCurrentSet.length} total triads on current string set [${currentStringSet}] for notes [${nextNotes.join(', ')}]`);
      
      // Filter by direction
      let triadsOnCurrentSet = allTriadsOnCurrentSet;
      if (direction === 'descending') {
        triadsOnCurrentSet = allTriadsOnCurrentSet.filter(t => t.avgFret < currentAvgFret);
      } else {
        triadsOnCurrentSet = allTriadsOnCurrentSet.filter(t => t.avgFret > currentAvgFret);
      }
      
      console.log(`🔍 After direction filter: ${triadsOnCurrentSet.length} triads in ${direction} direction (currentAvgFret: ${currentAvgFret.toFixed(1)})`);
      
      if (triadsOnCurrentSet.length > 0) {
        // Pick the closest one to current position
        const bestTriad = triadsOnCurrentSet.reduce((best, candidate) => {
          const bestMovement = Math.abs(best.avgFret - currentAvgFret);
          const candidateMovement = Math.abs(candidate.avgFret - currentAvgFret);
          return candidateMovement < bestMovement ? candidate : best;
        });
        
        const nextPos = {
          positions: bestTriad.positions,
          stringSet: currentStringSet,
          degrees: nextDegrees,
          notes: nextNotes
        };
        
        console.log('✅ Found on current string set:', nextPos);
        
        const newHistory = positionHistory.slice(0, historyIndex + 1);
        newHistory.push(nextPos);
        
        setCurrentPosition(nextPos.positions);
        setCurrentDegrees(nextPos.degrees);
        setNeckAreaSelectedPositions([]); // Clear any lingering selection
        setPositionHistory(newHistory);
        setHistoryIndex(newHistory.length - 1);
        
        if (onPositionChange) {
          onPositionChange({ canGoNext: true, canGoPrevious: true });
        }
        return;
      }
      
      // No triads on current string set in correct direction
      // Try ALL string sets to find the next triad (not just the "next" one)
      console.log(`🔄 No triads on current string set, searching all ${stringSetsInArea.length} string sets...`);
      
      for (const stringSet of stringSetsInArea) {
        if (JSON.stringify(stringSet) === JSON.stringify(currentStringSet)) continue;
        
        let triadsOnSet = findTriadsInNeckArea(nextNotes, stringSet);
        console.log(`   String set [${stringSet}]: ${triadsOnSet.length} triads found`);
        
        if (triadsOnSet.length > 0) {
          // Pick the one closest to current position
          const bestTriad = triadsOnSet.reduce((best, candidate) => {
            const bestMovement = Math.abs(best.avgFret - currentAvgFret);
            const candidateMovement = Math.abs(candidate.avgFret - currentAvgFret);
            return candidateMovement < bestMovement ? candidate : best;
          });
          
          const nextPos = {
            positions: bestTriad.positions,
            stringSet: stringSet,
            degrees: nextDegrees,
            notes: nextNotes
          };
          
          console.log('✅ Found on string set:', stringSet, nextPos);
          
          const newHistory = positionHistory.slice(0, historyIndex + 1);
          newHistory.push(nextPos);
          
          setCurrentPosition(nextPos.positions);
          setCurrentDegrees(nextPos.degrees);
          setCurrentStringSet(stringSet);
          setNeckAreaSelectedPositions([]); // Clear any lingering selection
          setPositionHistory(newHistory);
          setHistoryIndex(newHistory.length - 1);
          
          if (onPositionChange) {
            onPositionChange({ canGoNext: true, canGoPrevious: true });
          }
          return;
        }
      }
      
      // Still no valid triads found - the triad notes might not exist in the neck area
      // In this case, skip to the next triad in the cycle
      console.log(`⚠️ No positions found for triad [${nextNotes.join(', ')}] in neck area. Notes might not exist in selected area.`);
      console.log('🔄 Looping back to initial position');
      
      if (initialPosition) {
        const newHistory = positionHistory.slice(0, historyIndex + 1);
        newHistory.push(initialPosition);
        
        setCurrentPosition(initialPosition.positions);
        setCurrentDegrees(initialPosition.degrees);
        setCurrentStringSet(initialPosition.stringSet);
        setPositionHistory(newHistory);
        setHistoryIndex(newHistory.length - 1);
        
        if (onPositionChange) {
          onPositionChange({ canGoNext: true, canGoPrevious: true });
        }
      }
      
      return;
    }
    
    // LINEAR MODE - use existing algorithm
    const state = {
      currentStringSet,
      direction: direction,
      approachMode: approachMode || 'linear',
      bounds: { minFret: 0, maxFret: 17 },
      fretboard: FRETBOARD_DATA,
      initialPosition: initialPosition,
      precomputedPositions: precomputedPositions,
      allTriadsInCycle: allTriadsInCycle
    };

    const nextPos = getNextChordPosition(
      currentPosition,
      currentDegrees,
      cycleDef,
      config,
      state
    );

    if (nextPos) {
      // Add to history (remove any forward history if we're not at the end)
      const newHistory = positionHistory.slice(0, historyIndex + 1);
      newHistory.push(nextPos);
      
      setCurrentPosition(nextPos.positions);
      setCurrentDegrees(nextPos.degrees);
      setCurrentStringSet(nextPos.stringSet);
      setHighlightedPositions(nextPos.positions);
      setPositionHistory(newHistory);
      setHistoryIndex(newHistory.length - 1);
      
      if (onPositionChange) {
        onPositionChange({
          canGoNext: true,
          canGoPrevious: true
        });
      }
    }
  }, [currentPosition, currentDegrees, currentStringSet, cycle, config, direction, approachMode, neckArea, positionHistory, historyIndex, onPositionChange, findTriadsInNeckArea, getStringSetsInNeckArea, initialPosition, progression, progressionIndex]);

  const goToPrevious = useCallback(() => {
    // PROGRESSION MODE - cycle backwards through established positions
    // Only cycle if we have all positions established (positionHistory.length === progression.length)
    if (approachMode === 'progression' && positionHistory.length === progression.length) {
      const prevIndex = (progressionIndex - 1 + progression.length) % progression.length;
      const prevPos = positionHistory[prevIndex];

      if (prevPos) {
        setCurrentPosition(prevPos.positions);
        setCurrentStringSet(prevPos.stringSet);
        setProgressionIndex(prevIndex);
        setHistoryIndex(prevIndex);

        // Clear suggestions - we're just cycling through established positions now
        setProgressionSuggestions([]);
        setIsSelectingProgressionChord(false);

        if (onPositionChange) {
          onPositionChange({
            canGoNext: true,
            canGoPrevious: true,
            onNext: goToNext,
            onPrevious: goToPrevious,
            onReset: reset
          });
        }
      }
      return;
    }

    if (historyIndex > 0) {
      const prevIndex = historyIndex - 1;
      const prevPos = positionHistory[prevIndex];

      setCurrentPosition(prevPos.positions);
      setCurrentDegrees(prevPos.degrees);
      setCurrentStringSet(prevPos.stringSet);
      setHighlightedPositions(prevPos.positions);
      setHistoryIndex(prevIndex);

      if (onPositionChange) {
        onPositionChange({
          canGoNext: true,
          canGoPrevious: prevIndex > 0
        });
      }
    } else if (historyIndex === 0) {
      // Already at first position
      if (onPositionChange) {
        onPositionChange({
          canGoNext: true,
          canGoPrevious: false
        });
      }
    }
  }, [positionHistory, historyIndex, onPositionChange, approachMode, progression, progressionIndex]);

  const reset = useCallback(() => {
    // Reset to initial selection mode
    setIsSelectingInitial(true);
    setSelectedPositions([]);
    setCurrentPosition(null);
    setCurrentDegrees([1, 3, 5]);
    setCurrentStringSet([5, 4, 3]);
    setPositionHistory([]);
    setHistoryIndex(-1);
    setInitialPosition(null);

    // Reset progression mode state
    setProgressionIndex(0);
    setProgressionSuggestions([]);
    setProgressionSelectedPositions([]);

    // Show all highlighted positions from all triads in cycle (or progression)
    if (approachMode === 'progression' && progression.length > 0) {
      // For progression mode, highlight all notes of first chord for manual selection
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
      setIsSelectingProgressionChord(true);
      setHighlightedPositions([]);
    } else if (allTriadsInCycle.length > 0) {
      setProgressionHighlightedNotes([]);
      setIsSelectingProgressionChord(false);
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
  }, [allTriadsInCycle, onPositionChange, approachMode, progression]);

  // Expose navigation functions to parent
  useEffect(() => {
    if (onPositionChange) {
      onPositionChange({
        onNext: goToNext,
        onPrevious: goToPrevious,
        onReset: reset,
        canGoNext: true,
        canGoPrevious: historyIndex > 0
      });
    }
  }, [goToNext, goToPrevious, reset, historyIndex, onPositionChange]);

  // Get current triad info for display
  const currentTriadNotes = currentDegrees && config 
    ? buildTriadFromDegrees(currentDegrees, config.root, config.scaleType)
    : [];
  const currentTriadName = currentDegrees && config
    ? getTriadName(currentDegrees, config.root, config.scaleType)
    : '';

  // Get next triad info for display
  let nextTriadNotes = [];
  let nextTriadName = '';
  if (currentDegrees && config && cycle && CYCLES[cycle] && !isSelectingInitial) {
    const nextDegrees = getNextTriadDegrees(currentDegrees, CYCLES[cycle]);
    nextTriadNotes = buildTriadFromDegrees(nextDegrees, config.root, config.scaleType);
    nextTriadName = getTriadName(nextDegrees, config.root, config.scaleType);
  }

  // Debug: Log what's being passed to String components in neck area mode
  if (approachMode === 'neckArea') {
    console.log('🔍 Neck Area render:', {
      currentPosition: currentPosition ? currentPosition.map(p => `S${p.string}F${p.fret}`).join(', ') : 'none',
      neckAreaSelectedPositions: neckAreaSelectedPositions.length > 0 ? neckAreaSelectedPositions.map(p => `S${p.string}F${p.fret}`).join(', ') : 'none',
      isSelectingNeckAreaTriad,
      currentDegrees
    });
  }

    return (
    <div>
      {/* Linear mode: Select Initial Triad */}
      {approachMode === 'linear' && isSelectingInitial && (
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
      
      {/* Neck Area mode: Draw selection area or select triad */}
      {approachMode === 'neckArea' && !neckArea && (
        <div className="selection-toast neck-area-toast">
          <div className="selection-toast-content">
            <div className="selection-toast-title">Select Neck Area</div>
            <div className="selection-toast-message">
              Click and drag to draw a rectangle on the fretboard
            </div>
          </div>
        </div>
      )}
      
      {/* Neck Area mode: Triad selection */}
      {approachMode === 'neckArea' && neckArea && isSelectingNeckAreaTriad && (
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
      
      {/* Neck Area mode: Active progression */}
      {approachMode === 'neckArea' && neckArea && !isSelectingNeckAreaTriad && currentPosition && (
        <div className="selection-toast neck-area-toast active">
          <div className="selection-toast-content">
            <div className="selection-toast-title">Neck Area Mode</div>
            <div className="neck-area-info">
              <div>Current: {currentTriadName}</div>
              <div>Next: {nextTriadName}</div>
              <div>String Set: [{currentStringSet.join(', ')}]</div>
              <div>Positions: {currentPosition.map(p => `S${p.string}F${p.fret}`).join(', ')}</div>
            </div>
          </div>
        </div>
      )}
      
      {/* Suggestions mode: Select Initial Triad */}
      {approachMode === 'suggestions' && isSelectingInitial && (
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
      
      {/* Suggestions mode: Active - show suggestions */}
      {approachMode === 'suggestions' && !isSelectingInitial && currentPosition && (
        <div className="selection-toast suggestions-toast active">
          <div className="selection-toast-content">
            <div className="selection-toast-title">Choose Your Path</div>
            <div className="suggestions-info">
              <div>Current: <strong>{currentTriadName}</strong></div>
              <div>Next: <strong>{nextTriadName}</strong> ({suggestedTriads.length} options)</div>
            </div>
          </div>
        </div>
      )}

      {/* Progression mode: Selecting chord notes */}
      {approachMode === 'progression' && isSelectingProgressionChord && progression.length > 0 && (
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

      {/* Progression mode: Cycling through established positions */}
      {approachMode === 'progression' && !isSelectingProgressionChord && currentPosition && progression.length > 0 && (
        <div className="selection-toast progression-toast active">
          <div className="selection-toast-content">
            <div className="selection-toast-title">Cycling Progression</div>
            <div className="suggestions-info">
              <div>Current: <strong>{progression[progressionIndex]?.originalSymbol}</strong> ({progressionIndex + 1}/{progression.length})</div>
              <div style={{ color: '#B8976C', fontWeight: 600 }}>Use Next/Previous to cycle ↔</div>
            </div>
          </div>
        </div>
      )}

      {/* Cycle preview - show in both linear and neck area modes */}
      {allTriadsInCycle.length > 0 && approachMode !== 'progression' && (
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
        className={`fretboard ${approachMode === 'neckArea' ? 'neck-area-mode' : ''} ${approachMode === 'suggestions' ? 'suggestions-mode' : ''} ${approachMode === 'progression' ? 'progression-mode' : ''}`}
        onMouseUp={approachMode === 'neckArea' ? handleAreaMouseUp : undefined}
        onMouseLeave={approachMode === 'neckArea' ? handleAreaMouseUp : undefined}
      >
        {arrayFretboard.map((string, index) => (
          <String
            key={index}
            string={string}
            index={index}
            highlightedPositions={
              approachMode === 'linear' ? highlightedPositions :
              approachMode === 'neckArea' && currentPosition ? currentPosition :
              approachMode === 'suggestions' && isSelectingInitial ? highlightedPositions :
              approachMode === 'suggestions' && currentPosition ? currentPosition :
              approachMode === 'progression' && isSelectingProgressionChord ? progressionHighlightedNotes :
              approachMode === 'progression' && currentPosition ? currentPosition :
              []
            }
            selectedPositions={
              approachMode === 'linear' ? selectedPositions :
              approachMode === 'suggestions' && isSelectingInitial ? selectedPositions :
              approachMode === 'progression' && isSelectingProgressionChord ? progressionSelectedPositions :
              neckAreaSelectedPositions
            }
            areaHighlightedPositions={approachMode === 'neckArea' ? areaHighlightedPositions : []}
            neckArea={approachMode === 'neckArea' ? neckArea : null}
            suggestedTriads={
              approachMode === 'suggestions' && !isSelectingInitial ? suggestedTriads :
              []
            }
            onFretClick={handleFretClick}
            onFretInteraction={handleFretInteraction}
            approachMode={approachMode}
            isSelectingNeckAreaTriad={isSelectingNeckAreaTriad}
            isSelectingSuggestion={approachMode === 'suggestions' ? isSelectingSuggestion : approachMode === 'progression' ? isSelectingProgressionChord : false}
          />
        ))}
      </div>
    </div>
  );
}