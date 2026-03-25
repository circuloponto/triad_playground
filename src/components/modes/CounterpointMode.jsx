import { useReducer, useMemo, useCallback, useState, useRef } from 'react';
import { FRETBOARD_NOTES } from '../../data/fretboardManual';
import { SCALES, NOTE_NAMES } from '../../data/scales';
import { normalizeNote } from '../../utils/musicLogicManual';
import {
  SPECIES,
  CF_STRINGS,
  fretToMidi,
  midiToNoteName,
  midiToOctave,
  getIntervalClass,
  getMotionType,
  MOTION,
  validateCandidate,
  findValidNextNotes,
  autoGenerateLine,
  parseCantusInput,
  validateCantusFirmus,
  generateCantusFirmus
} from '../../utils/counterpoint';
import { useGuitarSound } from '../../hooks/useGuitarSound';
import './CounterpointMode.css';

// ── Voice definitions ──────────────────────────────────────────

const VOICE_COLORS = {
  cf: 'voice-cf',
  v1: 'voice-v1',
  v2: 'voice-v2',
  v3: 'voice-v3'
};

const VOICE_LABELS = {
  cf: 'Cantus Firmus',
  v1: 'Voice 1',
  v2: 'Voice 2',
  v3: 'Voice 3'
};

// ── Scale type labels ─────────────────────────────────────────

const SCALE_TYPE_OPTIONS = [
  { id: 'major', label: 'Major' },
  { id: 'minor', label: 'Minor' },
  { id: 'harmonicMinor', label: 'Harm. Minor' },
  { id: 'melodicMinor', label: 'Mel. Minor' },
  { id: 'harmonicMajor', label: 'Harm. Major' },
];

const SCALE_DISPLAY_NAMES = {
  major: 'major',
  minor: 'natural minor',
  harmonicMinor: 'harmonic minor',
  melodicMinor: 'melodic minor',
  harmonicMajor: 'harmonic major',
};

// ── Helpers ────────────────────────────────────────────────────

function getTotalBeatsNeeded(species, cfLength) {
  if (species === 2 || species === 4) return cfLength * 2;
  if (species === 3) return cfLength * 4;
  return cfLength;
}

function findNextIncompleteVoice(voices, totalBeatsNeeded, currentVoiceId) {
  const cpVoices = voices.filter(v => v.id !== 'cf');
  const currentIdx = cpVoices.findIndex(v => v.id === currentVoiceId);
  for (let i = 1; i <= cpVoices.length; i++) {
    const v = cpVoices[(currentIdx + i) % cpVoices.length];
    if (v.notes.length < totalBeatsNeeded) return v.id;
  }
  return null;
}

// ── Reducer ────────────────────────────────────────────────────

const initialState = {
  species: 1,
  numVoices: 2,
  scaleType: 'major',
  cfRoot: 'C',
  cfInputMode: 'fretboard', // 'fretboard' | 'text'
  voices: [
    { id: 'cf', notes: [], label: 'Cantus Firmus' },
    { id: 'v1', notes: [], label: 'Voice 1' }
  ],
  activeVoiceId: 'cf',
  currentBeat: 0,
  phase: 'input-cf', // 'input-cf' | 'compose' | 'review'
  scalePitchClasses: null // array of pitch classes (0-11) derived from CF root + scale type
};

function reducer(state, action) {
  switch (action.type) {
    case 'SET_SPECIES':
      return { ...state, species: action.payload };

    case 'SET_SCALE_TYPE':
      return { ...state, scaleType: action.payload };

    case 'SET_CF_ROOT':
      return { ...state, cfRoot: action.payload };

    case 'SET_NUM_VOICES': {
      const n = action.payload;
      const voiceIds = ['cf', 'v1', 'v2', 'v3'].slice(0, n);
      const voices = voiceIds.map(id => ({
        id,
        notes: state.voices.find(v => v.id === id)?.notes || [],
        label: VOICE_LABELS[id]
      }));
      return { ...state, numVoices: n, voices };
    }

    case 'SET_CF_INPUT_MODE':
      return { ...state, cfInputMode: action.payload };

    case 'ADD_CF_NOTE': {
      const cfVoice = state.voices.find(v => v.id === 'cf');
      if (!cfVoice || cfVoice.notes.length >= 16) return state;
      const newCf = { ...cfVoice, notes: [...cfVoice.notes, action.payload] };
      return {
        ...state,
        voices: state.voices.map(v => v.id === 'cf' ? newCf : v)
      };
    }

    case 'REMOVE_LAST_CF_NOTE': {
      const cfVoice = state.voices.find(v => v.id === 'cf');
      if (!cfVoice || cfVoice.notes.length === 0) return state;
      const newCf = { ...cfVoice, notes: cfVoice.notes.slice(0, -1) };
      return {
        ...state,
        voices: state.voices.map(v => v.id === 'cf' ? newCf : v)
      };
    }

    case 'SET_CF_FROM_TEXT': {
      const cfVoice = state.voices.find(v => v.id === 'cf');
      if (!cfVoice) return state;
      const newCf = { ...cfVoice, notes: action.payload };
      return {
        ...state,
        voices: state.voices.map(v => v.id === 'cf' ? newCf : v)
      };
    }

    case 'FINALIZE_CF': {
      // Derive scale pitch classes from the CF's first note + selected scale type
      const cf = state.voices.find(v => v.id === 'cf');
      const rootMidi = cf?.notes[0]?.midi;
      let scalePCs = null;
      if (rootMidi != null) {
        const rootClass = rootMidi % 12;
        const intervals = SCALES[state.scaleType] || SCALES.major;
        scalePCs = intervals.map(i => (rootClass + i) % 12);
      }
      const firstCpVoice = state.voices.find(v => v.id !== 'cf');
      return {
        ...state,
        phase: 'compose',
        activeVoiceId: firstCpVoice?.id || 'v1',
        currentBeat: 0,
        scalePitchClasses: scalePCs
      };
    }

    case 'SET_ACTIVE_VOICE':
      return {
        ...state,
        activeVoiceId: action.payload,
        currentBeat: state.voices.find(v => v.id === action.payload)?.notes.length || 0
      };

    case 'ADD_VOICE_NOTE': {
      const voice = state.voices.find(v => v.id === state.activeVoiceId);
      if (!voice) return state;
      const newVoice = { ...voice, notes: [...voice.notes, action.payload] };
      const newVoices = state.voices.map(v => v.id === state.activeVoiceId ? newVoice : v);

      const cfLen = state.voices.find(v => v.id === 'cf')?.notes.length || 0;
      const needed = getTotalBeatsNeeded(state.species, cfLen);

      const allComplete = newVoices
        .filter(v => v.id !== 'cf')
        .every(v => v.notes.length >= needed);

      if (allComplete) {
        return { ...state, voices: newVoices, currentBeat: newVoice.notes.length, phase: 'review' };
      }

      // If current voice is now complete, auto-switch to next incomplete voice
      if (newVoice.notes.length >= needed) {
        const nextId = findNextIncompleteVoice(newVoices, needed, state.activeVoiceId);
        if (nextId) {
          const nextVoice = newVoices.find(v => v.id === nextId);
          return {
            ...state,
            voices: newVoices,
            activeVoiceId: nextId,
            currentBeat: nextVoice?.notes.length || 0
          };
        }
      }

      return { ...state, voices: newVoices, currentBeat: state.currentBeat + 1 };
    }

    case 'UNDO_VOICE_NOTE': {
      const voice = state.voices.find(v => v.id === state.activeVoiceId);
      if (!voice || voice.notes.length === 0 || voice.id === 'cf') return state;
      const newVoice = { ...voice, notes: voice.notes.slice(0, -1) };
      return {
        ...state,
        voices: state.voices.map(v => v.id === state.activeVoiceId ? newVoice : v),
        currentBeat: Math.max(0, state.currentBeat - 1),
        phase: 'compose'
      };
    }

    case 'AUTO_COMPLETE': {
      const generatedNotes = action.payload;
      if (!generatedNotes) return state;
      const voice = state.voices.find(v => v.id === state.activeVoiceId);
      if (!voice) return state;
      const newVoice = { ...voice, notes: generatedNotes };
      const newVoices = state.voices.map(v => v.id === state.activeVoiceId ? newVoice : v);

      const cfLen = state.voices.find(v => v.id === 'cf')?.notes.length || 0;
      const needed = getTotalBeatsNeeded(state.species, cfLen);

      const allComplete = newVoices
        .filter(v => v.id !== 'cf')
        .every(v => v.notes.length >= needed);

      if (allComplete) {
        return { ...state, voices: newVoices, currentBeat: generatedNotes.length, phase: 'review' };
      }

      // Auto-switch to next incomplete voice
      const nextId = findNextIncompleteVoice(newVoices, needed, state.activeVoiceId);
      if (nextId) {
        const nextVoice = newVoices.find(v => v.id === nextId);
        return {
          ...state,
          voices: newVoices,
          activeVoiceId: nextId,
          currentBeat: nextVoice?.notes.length || 0,
          phase: 'compose'
        };
      }

      return { ...state, voices: newVoices, currentBeat: generatedNotes.length, phase: 'compose' };
    }

    case 'AUTO_COMPLETE_ALL': {
      // payload: { [voiceId]: notes[] }
      const voiceNotesMap = action.payload;
      const newVoices = state.voices.map(v =>
        voiceNotesMap[v.id] ? { ...v, notes: voiceNotesMap[v.id] } : v
      );
      const cfLen = state.voices.find(v => v.id === 'cf')?.notes.length || 0;
      const needed = getTotalBeatsNeeded(state.species, cfLen);
      const allComplete = newVoices
        .filter(v => v.id !== 'cf')
        .every(v => v.notes.length >= needed);

      if (allComplete) {
        return { ...state, voices: newVoices, currentBeat: needed, phase: 'review' };
      }

      // Some voices generated, some didn't — switch to first incomplete
      const nextId = findNextIncompleteVoice(newVoices, needed, state.activeVoiceId);
      if (nextId) {
        const nextVoice = newVoices.find(v => v.id === nextId);
        return {
          ...state,
          voices: newVoices,
          activeVoiceId: nextId,
          currentBeat: nextVoice?.notes.length || 0,
          phase: 'compose'
        };
      }
      return { ...state, voices: newVoices, phase: 'compose' };
    }

    case 'RESET':
      return {
        ...initialState,
        species: state.species,
        numVoices: state.numVoices,
        scaleType: state.scaleType,
        cfRoot: state.cfRoot,
        voices: state.voices.map(v => ({ ...v, notes: [] }))
      };

    case 'EDIT': {
      // Go back to compose, clear non-CF voices
      return {
        ...state,
        phase: 'compose',
        voices: state.voices.map(v =>
          v.id === 'cf' ? v : { ...v, notes: [] }
        ),
        activeVoiceId: state.voices.find(v => v.id !== 'cf')?.id || 'v1',
        currentBeat: 0
      };
    }

    default:
      return state;
  }
}

// ── Interval display names ────────────────────────────────────

const INTERVAL_DISPLAY = {
  0: 'Unison', 1: 'm2', 2: 'M2', 3: 'm3', 4: 'M3', 5: 'P4',
  6: 'TT', 7: 'P5', 8: 'm6', 9: 'M6', 10: 'm7', 11: 'M7'
};

const MOTION_DISPLAY = {
  [MOTION.CONTRARY]: 'Contrary',
  [MOTION.OBLIQUE]: 'Oblique',
  [MOTION.SIMILAR]: 'Similar',
  [MOTION.PARALLEL]: 'Parallel'
};

// ── Component ──────────────────────────────────────────────────

export default function CounterpointMode() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [cfTextInput, setCfTextInput] = useState('');
  const [cfTextErrors, setCfTextErrors] = useState([]);
  const [hoveredFret, setHoveredFret] = useState(null);
  const { playNote, playSequence, playPolyphonic, stopAll, isPlaying, isLoaded, currentPlayingIndex } = useGuitarSound();
  const playbackBeatGroupsRef = useRef(null);

  const { species, numVoices, scaleType, cfRoot, cfInputMode, voices, activeVoiceId, currentBeat, phase, scalePitchClasses } = state;

  const cfVoice = voices.find(v => v.id === 'cf');
  const activeVoice = voices.find(v => v.id === activeVoiceId);

  // Total beats needed for counterpoint voices
  const cfLength = cfVoice?.notes.length || 0;
  const totalBeatsNeeded = useMemo(() => {
    if (species === 2 || species === 4) return cfLength * 2;
    if (species === 3) return cfLength * 4;
    return cfLength;
  }, [species, cfLength]);

  // CF validation
  const cfWarnings = useMemo(() => {
    if (!cfVoice || cfVoice.notes.length < 2) return [];
    return validateCantusFirmus(cfVoice.notes);
  }, [cfVoice]);

  // Valid next notes for compose phase
  const validNotes = useMemo(() => {
    if (phase !== 'compose' || !activeVoice || activeVoiceId === 'cf') return [];
    if (activeVoice.notes.length >= totalBeatsNeeded) return [];
    return findValidNextNotes(state);
  }, [phase, state, activeVoice, activeVoiceId, totalBeatsNeeded]);

  // Build a set of valid positions for quick lookup
  const validPositionSet = useMemo(() => {
    const set = new Set();
    for (const n of validNotes) {
      set.add(`${n.stringIndex}-${n.fretIndex}`);
    }
    return set;
  }, [validNotes]);

  // Build placed-note lookup: Map<"si-fi", voiceId[]>
  const placedNoteMap = useMemo(() => {
    const map = new Map();
    for (const voice of voices) {
      for (const note of voice.notes) {
        if (note.stringIndex != null && note.fretIndex != null) {
          const key = `${note.stringIndex}-${note.fretIndex}`;
          if (!map.has(key)) map.set(key, []);
          map.get(key).push(voice.id);
        }
      }
    }
    return map;
  }, [voices]);

  // Build a set of currently playing positions for highlight
  const playingPositionSet = useMemo(() => {
    const set = new Set();
    if (!isPlaying || currentPlayingIndex < 0 || !playbackBeatGroupsRef.current) return set;
    const group = playbackBeatGroupsRef.current[currentPlayingIndex];
    if (group) {
      for (const pos of group.positions) {
        set.add(`${pos.string}-${pos.fret}`);
      }
    }
    return set;
  }, [isPlaying, currentPlayingIndex]);

  // Compute scale pitch classes from cfRoot + scaleType (available in all phases including input-cf)
  const cfScalePitchClasses = useMemo(() => {
    const rootSemitone = NOTE_NAMES.indexOf(cfRoot);
    if (rootSemitone < 0) return [];
    const intervals = SCALES[scaleType] || SCALES.major;
    return intervals.map(i => (rootSemitone + i) % 12);
  }, [cfRoot, scaleType]);

  // Build a set of all scale-tone fretboard positions (for showing full scale pattern)
  const scalePositionSet = useMemo(() => {
    const set = new Set();
    const pcs = scalePitchClasses || cfScalePitchClasses;
    if (!pcs || pcs.length === 0) return set;
    for (let si = 0; si < FRETBOARD_NOTES.length; si++) {
      for (let fi = 0; fi < FRETBOARD_NOTES[si].length; fi++) {
        const midi = fretToMidi(si, fi);
        if (pcs.includes(midi % 12)) {
          set.add(`${si}-${fi}`);
        }
      }
    }
    return set;
  }, [scalePitchClasses, cfScalePitchClasses]);

  // Compute hover info for placed notes
  const hoverInfo = useMemo(() => {
    if (!hoveredFret) return null;
    const { stringIndex, fretIndex } = hoveredFret;
    const key = `${stringIndex}-${fretIndex}`;
    const midi = fretToMidi(stringIndex, fretIndex);
    const noteName = midiToNoteName(midi);
    const octave = midiToOctave(midi);

    // Check if it's a placed note
    const placedVoices = placedNoteMap.get(key);
    if (!placedVoices || placedVoices.length === 0) {
      // Check if it's a valid position — show what interval it would form
      if (validPositionSet.has(key) && cfVoice) {
        const cfBeatIdx = species === 1 ? (activeVoice?.notes.length || 0)
          : species === 3 ? Math.floor((activeVoice?.notes.length || 0) / 4)
          : Math.floor((activeVoice?.notes.length || 0) / 2);
        const cfNote = cfVoice.notes[cfBeatIdx];
        if (cfNote) {
          const ic = getIntervalClass(midi, cfNote.midi);
          const dir = midi > cfNote.midi ? 'above' : midi < cfNote.midi ? 'below' : '';
          return { noteName, octave, interval: INTERVAL_DISPLAY[ic], direction: dir, type: 'valid' };
        }
      }
      return null;
    }

    // It's a placed note — find beat info for each voice
    const details = [];
    for (const vId of placedVoices) {
      const voice = voices.find(v => v.id === vId);
      if (!voice) continue;
      const beatIdx = voice.notes.findIndex(n => n.stringIndex === stringIndex && n.fretIndex === fretIndex);
      if (beatIdx < 0) continue;

      if (vId === 'cf') {
        details.push({ voice: 'CF', beat: beatIdx + 1, note: `${noteName}${octave}` });
        continue;
      }

      // Find corresponding CF note
      const cfBeatIdx = species === 1 ? beatIdx
        : species === 3 ? Math.floor(beatIdx / 4)
        : Math.floor(beatIdx / 2);
      const cfNote = cfVoice?.notes[cfBeatIdx];

      let interval = '—';
      let direction = '';
      let motion = null;

      if (cfNote) {
        const ic = getIntervalClass(midi, cfNote.midi);
        interval = INTERVAL_DISPLAY[ic] || `${ic}st`;
        direction = midi > cfNote.midi ? 'above' : midi < cfNote.midi ? 'below' : '';

        // Motion from previous beat
        if (beatIdx > 0 && cfBeatIdx > 0) {
          const prevNote = voice.notes[beatIdx - 1];
          const prevCfBeatIdx = species === 1 ? beatIdx - 1
            : species === 3 ? Math.floor((beatIdx - 1) / 4)
            : Math.floor((beatIdx - 1) / 2);
          const prevCfNote = cfVoice?.notes[prevCfBeatIdx];
          if (prevNote && prevCfNote) {
            const mt = getMotionType(prevNote.midi, midi, prevCfNote.midi, cfNote.midi);
            motion = MOTION_DISPLAY[mt] || mt;
          }
        }
      }

      details.push({
        voice: voice.label,
        beat: beatIdx + 1,
        note: `${noteName}${octave}`,
        interval,
        direction,
        motion
      });
    }

    return { type: 'placed', details };
  }, [hoveredFret, placedNoteMap, validPositionSet, voices, cfVoice, species, activeVoice]);

  // ── Handlers ──

  const handleFretClick = useCallback((stringIndex, fretIndex) => {
    const midi = fretToMidi(stringIndex, fretIndex);
    const noteName = midiToNoteName(midi);

    if (phase === 'input-cf') {
      if (!CF_STRINGS.includes(stringIndex)) return; // CF restricted to lowest 2 strings
      if (!cfScalePitchClasses.includes(midi % 12)) return; // Only scale notes allowed
      if (cfVoice && cfVoice.notes.length >= 16) return;
      playNote(stringIndex, fretIndex);
      dispatch({
        type: 'ADD_CF_NOTE',
        payload: { noteName, midi, stringIndex, fretIndex }
      });
    } else if (phase === 'compose') {
      const key = `${stringIndex}-${fretIndex}`;
      if (!validPositionSet.has(key)) return;
      playNote(stringIndex, fretIndex);
      dispatch({
        type: 'ADD_VOICE_NOTE',
        payload: { noteName, midi, stringIndex, fretIndex }
      });
    }
  }, [phase, cfVoice, validPositionSet, cfScalePitchClasses, playNote, dispatch]);

  const handleTextSubmit = useCallback(() => {
    const { notes, errors } = parseCantusInput(cfTextInput);
    if (errors.length > 0) {
      setCfTextErrors(errors);
      return;
    }
    if (notes.length < 2) {
      setCfTextErrors(['Enter at least 2 notes']);
      return;
    }
    setCfTextErrors([]);
    dispatch({ type: 'SET_CF_FROM_TEXT', payload: notes });
  }, [cfTextInput]);

  const handleFinalizeCf = useCallback(() => {
    if (!cfVoice || cfVoice.notes.length < 2) return;
    dispatch({ type: 'FINALIZE_CF' });
  }, [cfVoice]);

  const handleGenerateCf = useCallback(() => {
    const cfNotes = generateCantusFirmus(10, scaleType, cfRoot);
    if (cfNotes) {
      dispatch({ type: 'SET_CF_FROM_TEXT', payload: cfNotes });
    }
  }, [scaleType, cfRoot]);

  const handleAutoComplete = useCallback(() => {
    const cfLen = cfVoice?.notes.length || 0;
    const needed = getTotalBeatsNeeded(species, cfLen);

    // Gather all incomplete counterpoint voices (starting from current active)
    const cpVoices = voices.filter(v => v.id !== 'cf');
    const startIdx = cpVoices.findIndex(v => v.id === activeVoiceId);
    const ordered = [];
    for (let i = 0; i < cpVoices.length; i++) {
      ordered.push(cpVoices[(startIdx + i) % cpVoices.length]);
    }
    const incomplete = ordered.filter(v => v.notes.length < needed);
    if (incomplete.length === 0) return;

    // Generate each voice in sequence, building up simulated state
    let simVoices = JSON.parse(JSON.stringify(voices));
    const generated = {};

    for (const v of incomplete) {
      const simState = {
        ...state,
        voices: simVoices,
        activeVoiceId: v.id,
        currentBeat: simVoices.find(sv => sv.id === v.id)?.notes.length || 0
      };
      const result = autoGenerateLine(simState);
      if (result) {
        generated[v.id] = result;
        // Update simVoices so the next voice sees this one as complete
        simVoices = simVoices.map(sv => sv.id === v.id ? { ...sv, notes: result } : sv);
      }
    }

    if (Object.keys(generated).length > 0) {
      dispatch({ type: 'AUTO_COMPLETE_ALL', payload: generated });
    }
  }, [state, voices, cfVoice, species, activeVoiceId]);

  const handlePlayAll = useCallback(() => {
    if (isPlaying) { stopAll(); playbackBeatGroupsRef.current = null; return; }

    // Determine subdivision ratio based on species
    let ratio = 1;
    if (species === 2 || species === 4) ratio = 2;
    if (species === 3) ratio = 4;

    const totalSubs = cfLength * ratio;
    const cpVoices = voices.filter(v => v.id !== 'cf');
    const posHistory = [];

    for (let sub = 0; sub < totalSubs; sub++) {
      const cfBeat = Math.floor(sub / ratio);
      const isNewCfBeat = sub % ratio === 0;
      const positions = [];

      // CF note plays at the start of each CF beat (simultaneous with CP voice)
      if (isNewCfBeat) {
        const cfNote = cfVoice?.notes[cfBeat];
        if (cfNote && cfNote.stringIndex != null) {
          positions.push({ string: cfNote.stringIndex, fret: cfNote.fretIndex });
        }
      }

      // Counterpoint voice notes at this subdivision
      for (const v of cpVoices) {
        const note = v.notes[sub];
        if (note && note.stringIndex != null) {
          positions.push({ string: note.stringIndex, fret: note.fretIndex });
        }
      }

      if (positions.length > 0) {
        posHistory.push({ positions });
      }
    }

    playbackBeatGroupsRef.current = posHistory;
    if (posHistory.length > 0) playPolyphonic(posHistory, 0.7);
  }, [isPlaying, stopAll, voices, cfVoice, cfLength, species, playPolyphonic]);

  const handlePlayVoice = useCallback((voiceId) => {
    if (isPlaying) { stopAll(); playbackBeatGroupsRef.current = null; return; }
    const voice = voices.find(v => v.id === voiceId);
    if (!voice) return;
    const posHistory = voice.notes
      .filter(n => n.stringIndex != null)
      .map(n => ({ positions: [{ string: n.stringIndex, fret: n.fretIndex }] }));
    playbackBeatGroupsRef.current = posHistory;
    if (posHistory.length > 0) playSequence(posHistory);
  }, [isPlaying, stopAll, voices, playSequence]);

  // ── Fretboard rendering helpers ──

  const getFretClass = useCallback((stringIndex, fretIndex) => {
    const key = `${stringIndex}-${fretIndex}`;
    const classes = ['fret'];

    // During playback, only show currently playing notes — hide everything else
    if (isPlaying) {
      if (playingPositionSet.has(key)) {
        classes.push('cp-playing');
      }
      return classes.join(' ');
    }

    // During CF input phase: dim non-CF strings and non-scale positions
    if (phase === 'input-cf') {
      if (!CF_STRINGS.includes(stringIndex) || !scalePositionSet.has(key)) {
        classes.push('cp-invalid');
        return classes.join(' ');
      }
    }

    const placedVoices = placedNoteMap.get(key);
    const isValid = validPositionSet.has(key);
    const isScale = scalePositionSet.has(key);

    if (phase === 'compose' && isValid) {
      classes.push('cp-valid', VOICE_COLORS[activeVoiceId] || '');
    } else if (placedVoices && placedVoices.length > 0) {
      // Show the "most important" placed color (CF > active voice > others)
      const showVoice = placedVoices.includes('cf') ? 'cf'
        : placedVoices.includes(activeVoiceId) ? activeVoiceId
        : placedVoices[0];
      classes.push('cp-placed', VOICE_COLORS[showVoice] || '');

      // Highlight current beat's note
      if (activeVoice) {
        const note = activeVoice.notes[currentBeat - 1];
        if (note && note.stringIndex === stringIndex && note.fretIndex === fretIndex) {
          classes.push('cp-current-beat');
        }
      }
    } else if ((phase === 'compose' || phase === 'review') && isScale) {
      // Scale tone but not valid/placed — show subtly
      classes.push('cp-scale');
    } else if (phase === 'compose' && !isValid && validNotes.length > 0) {
      classes.push('cp-invalid');
    }

    return classes.join(' ');
  }, [phase, placedNoteMap, validPositionSet, scalePositionSet, activeVoiceId, activeVoice, currentBeat, validNotes, playingPositionSet, isPlaying]);

  const shouldShowNote = useCallback((stringIndex, fretIndex) => {
    const key = `${stringIndex}-${fretIndex}`;
    // During playback, only show the currently playing notes
    if (isPlaying) return playingPositionSet.has(key);
    if (validPositionSet.has(key)) return true;
    if (placedNoteMap.has(key)) return true;
    if ((phase === 'compose' || phase === 'review') && scalePositionSet.has(key)) return true;
    if (phase === 'input-cf') return CF_STRINGS.includes(stringIndex) && scalePositionSet.has(key);
    return false;
  }, [validPositionSet, placedNoteMap, phase, playingPositionSet, scalePositionSet, isPlaying]);

  const renderVoiceDots = useCallback((stringIndex, fretIndex) => {
    const key = `${stringIndex}-${fretIndex}`;
    const placedVoices = placedNoteMap.get(key);
    if (!placedVoices || placedVoices.length <= 1) return null;
    return (
      <div className="cp-voice-dots">
        {placedVoices.map(vId => (
          <div key={vId} className={`cp-voice-dot ${VOICE_COLORS[vId]}`} />
        ))}
      </div>
    );
  }, [placedNoteMap]);

  // ── Render ──

  return (
    <div className="counterpoint-mode">
      {/* Header */}
      <div className="app-header">
        <h1 className="app-title">Counterpoint</h1>
        <span className="cp-phase">
          {phase === 'input-cf' ? 'Cantus Firmus' : phase === 'compose' ? 'Compose' : 'Review'}
        </span>
      </div>

      {/* Config — only in input-cf phase */}
      {phase === 'input-cf' && (
        <div className="cp-config">
          <span className="cp-config-label">Species:</span>
          <div className="cp-config-buttons">
            {[1, 2, 3, 4, 5].map(s => (
              <button
                key={s}
                className={`cp-config-btn ${species === s ? 'active' : ''}`}
                onClick={() => dispatch({ type: 'SET_SPECIES', payload: s })}
              >
                {s === 5 ? 'Florid' : `${s}${s === 1 ? 'st' : s === 2 ? 'nd' : s === 3 ? 'rd' : 'th'}`}
              </button>
            ))}
          </div>

          <div className="cp-config-separator" />

          <span className="cp-config-label">Voices:</span>
          <div className="cp-config-buttons">
            {[2, 3, 4].map(n => (
              <button
                key={n}
                className={`cp-config-btn ${numVoices === n ? 'active' : ''}`}
                onClick={() => dispatch({ type: 'SET_NUM_VOICES', payload: n })}
              >
                {n}
              </button>
            ))}
          </div>

          <div className="cp-config-separator" />

          <span className="cp-config-label">Root:</span>
          <div className="cp-config-buttons cp-root-buttons">
            {NOTE_NAMES.map(n => (
              <button
                key={n}
                className={`cp-config-btn cp-root-btn ${cfRoot === n ? 'active' : ''}`}
                onClick={() => dispatch({ type: 'SET_CF_ROOT', payload: n })}
              >
                {n}
              </button>
            ))}
          </div>

          <div className="cp-config-separator" />

          <span className="cp-config-label">Scale:</span>
          <div className="cp-config-buttons">
            {SCALE_TYPE_OPTIONS.map(s => (
              <button
                key={s.id}
                className={`cp-config-btn ${scaleType === s.id ? 'active' : ''}`}
                onClick={() => dispatch({ type: 'SET_SCALE_TYPE', payload: s.id })}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="cp-config-separator" />

          <div className="cp-input-toggle">
            <button
              className={`cp-input-toggle-btn ${cfInputMode === 'fretboard' ? 'active' : ''}`}
              onClick={() => dispatch({ type: 'SET_CF_INPUT_MODE', payload: 'fretboard' })}
            >
              Fretboard
            </button>
            <button
              className={`cp-input-toggle-btn ${cfInputMode === 'text' ? 'active' : ''}`}
              onClick={() => dispatch({ type: 'SET_CF_INPUT_MODE', payload: 'text' })}
            >
              Text
            </button>
          </div>
        </div>
      )}

      {/* CF Text Input */}
      {phase === 'input-cf' && cfInputMode === 'text' && (
        <div className="cp-cf-input">
          <div className="cp-cf-text-row">
            <input
              type="text"
              className="cp-cf-text-input"
              value={cfTextInput}
              onChange={(e) => setCfTextInput(e.target.value)}
              placeholder="C D E F G A G F E D C"
              onKeyDown={(e) => e.key === 'Enter' && handleTextSubmit()}
            />
            <button className="cp-action-btn" onClick={handleTextSubmit}>
              Parse
            </button>
          </div>
          <span className="cp-cf-hint">
            Enter notes separated by spaces. Use octave numbers (C4, D3) or let them auto-resolve.
          </span>
          {cfTextErrors.length > 0 && (
            <div className="cp-cf-warnings">
              {cfTextErrors.map((err, i) => (
                <div key={i} className="cp-cf-warning">{err}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CF fretboard input info */}
      {phase === 'input-cf' && cfInputMode === 'fretboard' && (
        <div className="cp-cf-input">
          <span className="cp-cf-hint">
            Step 1: Build the cantus firmus on the two lowest strings (E and A). Click notes on the fretboard or generate one automatically.
            Then you'll write counterpoint voices against it. ({cfVoice?.notes.length || 0}/16 notes)
          </span>
        </div>
      )}

      {/* CF warnings */}
      {phase === 'input-cf' && cfWarnings.length > 0 && (
        <div className="cp-cf-warnings">
          {cfWarnings.map((w, i) => (
            <div key={i} className="cp-cf-warning">{w.description}</div>
          ))}
        </div>
      )}

      {/* CF action buttons */}
      {phase === 'input-cf' && (
        <div className="cp-controls">
          <button
            className="cp-action-btn"
            onClick={handleGenerateCf}
          >
            Generate CF
          </button>
          <button
            className="cp-action-btn"
            onClick={handleFinalizeCf}
            disabled={!cfVoice || cfVoice.notes.length < 2}
          >
            Done
          </button>
          {cfInputMode === 'fretboard' && cfVoice && cfVoice.notes.length > 0 && (
            <button
              className="cp-action-btn secondary"
              onClick={() => dispatch({ type: 'REMOVE_LAST_CF_NOTE' })}
            >
              Undo
            </button>
          )}
          <button
            className="cp-action-btn danger"
            onClick={() => dispatch({ type: 'RESET' })}
          >
            Reset
          </button>
        </div>
      )}

      {/* Compose phase UI */}
      {phase === 'compose' && (
        <>
          {/* Voice tabs */}
          <div className="cp-voice-tabs">
            {voices.filter(v => v.id !== 'cf').map(v => (
              <button
                key={v.id}
                className={`cp-voice-tab ${activeVoiceId === v.id ? 'active' : ''}`}
                onClick={() => dispatch({ type: 'SET_ACTIVE_VOICE', payload: v.id })}
              >
                <span className={`cp-tab-dot ${VOICE_COLORS[v.id]}`}
                  style={{ background: `var(--cp-${v.id})` }} />
                {v.label}
                <span className="cp-tab-count">
                  {v.notes.length}/{totalBeatsNeeded}
                </span>
              </button>
            ))}
          </div>

          {/* Beat indicator */}
          <div className="cp-beat-indicator">
            <span className="cp-beat-label">Beat:</span>
            {Array.from({ length: totalBeatsNeeded }, (_, i) => {
              const isFilled = activeVoice && i < activeVoice.notes.length;
              const isCurrent = i === (activeVoice?.notes.length || 0);
              return (
                <div
                  key={i}
                  className={`cp-beat-dot${isFilled ? ` filled ${VOICE_COLORS[activeVoiceId]}` : ''}${isCurrent ? ' current' : ''}`}
                />
              );
            })}
          </div>

          {/* Compose controls */}
          <div className="cp-controls">
            <button
              className="cp-action-btn secondary"
              onClick={() => dispatch({ type: 'UNDO_VOICE_NOTE' })}
              disabled={!activeVoice || activeVoice.notes.length === 0 || activeVoiceId === 'cf'}
            >
              Undo
            </button>
            <button
              className="cp-action-btn"
              onClick={handleAutoComplete}
              disabled={activeVoiceId === 'cf'}
            >
              Auto-Complete
            </button>
            <button
              className="cp-action-btn danger"
              onClick={() => dispatch({ type: 'RESET' })}
            >
              Reset
            </button>
          </div>

          {/* Compose info */}
          <div className="cp-compose-info">
            <span className="cp-compose-stat">
              Species: <strong>{species === 5 ? 'Florid' : species}</strong>
            </span>
            {cfVoice?.notes[0] && (
              <span className="cp-compose-stat">
                Key: <strong>{cfVoice.notes[0].noteName} {SCALE_DISPLAY_NAMES[scaleType] || scaleType}</strong>
              </span>
            )}
            <span className="cp-compose-stat">
              Valid positions: <strong>{validNotes.length}</strong>
            </span>
            {activeVoice && activeVoice.notes.length === 0 && validNotes.length > 0 && (
              <span className="cp-compose-stat">
                Step 2: Click a highlighted note to place your first counterpoint note. Only positions that follow the rules are shown.
              </span>
            )}
            {activeVoice && activeVoice.notes.length >= totalBeatsNeeded && (
              <span className="cp-compose-stat">
                <strong>Voice complete!</strong> Switch to another voice or continue.
              </span>
            )}
          </div>
        </>
      )}

      {/* Review phase UI */}
      {phase === 'review' && (
        <div className="cp-review-panel">
          <div className="cp-review-title">Counterpoint Complete</div>
          <div className="cp-review-subtitle">
            {species === 5 ? 'Florid' : `${species}${species === 1 ? 'st' : species === 2 ? 'nd' : species === 3 ? 'rd' : 'th'} Species`} — {numVoices} voices
          </div>
          <div className="cp-playback-controls">
            <button
              className="cp-playback-btn"
              onClick={handlePlayAll}
              disabled={!isLoaded}
            >
              {isPlaying ? 'Stop' : 'Play All'}
            </button>
            {voices.map(v => (
              <button
                key={v.id}
                className={`cp-playback-btn solo active-${VOICE_COLORS[v.id]}`}
                onClick={() => handlePlayVoice(v.id)}
                disabled={!isLoaded}
              >
                {v.label}
              </button>
            ))}
          </div>
          <div className="cp-controls" style={{ marginTop: 8 }}>
            <button
              className="cp-action-btn secondary"
              onClick={() => dispatch({ type: 'EDIT' })}
            >
              Edit
            </button>
            <button
              className="cp-action-btn danger"
              onClick={() => dispatch({ type: 'RESET' })}
            >
              Reset
            </button>
          </div>
        </div>
      )}

      {/* Voice legend */}
      <div className="cp-legend">
        {voices.map(v => (
          <div key={v.id} className="cp-legend-item">
            <div className={`cp-legend-dot ${VOICE_COLORS[v.id]}`} />
            {v.label}
          </div>
        ))}
      </div>

      {/* Toast — compose phase info */}
      {phase === 'compose' && validNotes.length > 0 && (
        <div className="cp-toast">
          <div className="cp-toast-content">
            <div className="cp-toast-title">
              Placing: {activeVoice?.label}
            </div>
            <div className="cp-toast-message">
              Click a highlighted position to place beat {(activeVoice?.notes.length || 0) + 1}
            </div>
            <div className="cp-toast-info">
              <div>CF note: <strong>
                {cfVoice?.notes[
                  species === 1 ? (activeVoice?.notes.length || 0)
                    : species === 3 ? Math.floor((activeVoice?.notes.length || 0) / 4)
                    : Math.floor((activeVoice?.notes.length || 0) / 2)
                ]?.noteName || '—'}
              </strong></div>
              <div>Valid: <strong>{validNotes.length}</strong> positions</div>
            </div>
          </div>
        </div>
      )}

      {/* Hover tooltip */}
      {hoverInfo && (
        <div className="cp-hover-tooltip">
          {hoverInfo.type === 'valid' && (
            <span>{hoverInfo.noteName}{hoverInfo.octave} — {hoverInfo.interval} {hoverInfo.direction} CF</span>
          )}
          {hoverInfo.type === 'placed' && hoverInfo.details.map((d, i) => (
            <div key={i} className="cp-hover-detail">
              <strong>{d.voice}</strong> beat {d.beat}: {d.note}
              {d.interval && <> — {d.interval} {d.direction} CF</>}
              {d.motion && <> · {d.motion} motion</>}
            </div>
          ))}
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
                onMouseEnter={() => setHoveredFret({ stringIndex, fretIndex })}
                onMouseLeave={() => setHoveredFret(null)}
              >
                {shouldShowNote(stringIndex, fretIndex) && (
                  <span className="note">{normalizeNote(note)}</span>
                )}
                {renderVoiceDots(stringIndex, fretIndex)}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
