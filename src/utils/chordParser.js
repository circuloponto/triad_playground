import { CHORD_TYPES, CHORD_ALIASES } from '../data/chords';
import { noteToSemitone, semitoneToNote } from '../data/scales';

/**
 * Parse a chord symbol into its components
 * Examples: "Cmaj7", "Dm", "G7", "F#m7b5", "Bb9"
 * 
 * @param {string} chordSymbol - The chord symbol to parse
 * @returns {Object|null} - { root: 'C', type: 'maj7', intervals: [0,4,7,11], notes: ['C','E','G','B'] } or null if invalid
 */
export function parseChord(chordSymbol) {
  if (!chordSymbol || typeof chordSymbol !== 'string') {
    return null;
  }
  
  // Trim whitespace
  const trimmed = chordSymbol.trim();
  if (trimmed.length === 0) {
    return null;
  }
  
  // Extract root note (first 1-2 characters)
  // Valid roots: C, C#, Cb, D, D#, Db, etc.
  let root = '';
  let restOfChord = '';
  
  // Check for two-character root (e.g., C#, Bb)
  if (trimmed.length >= 2) {
    const firstTwo = trimmed.substring(0, 2);
    const secondChar = trimmed.charAt(1);
    
    if (secondChar === '#' || secondChar === 'b' || secondChar === '♯' || secondChar === '♭') {
      root = firstTwo.replace('♯', '#').replace('♭', 'b');
      restOfChord = trimmed.substring(2);
    } else {
      root = trimmed.charAt(0);
      restOfChord = trimmed.substring(1);
    }
  } else {
    root = trimmed.charAt(0);
    restOfChord = '';
  }
  
  // Validate root note
  const validNotes = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const rootLetter = root.charAt(0).toUpperCase();
  
  if (!validNotes.includes(rootLetter)) {
    return null;
  }
  
  // Normalize root (capitalize)
  root = rootLetter + root.substring(1);
  
  // Parse chord quality/type from the rest
  let chordType = restOfChord || 'major'; // Empty = major triad
  
  // Check if it's an alias
  if (CHORD_ALIASES[chordType]) {
    chordType = CHORD_ALIASES[chordType];
  }
  
  // Check if the chord type exists
  if (!CHORD_TYPES[chordType]) {
    // Try to find a partial match (for flexibility)
    const possibleMatch = Object.keys(CHORD_ALIASES).find(alias => 
      chordType.toLowerCase() === alias.toLowerCase()
    );
    
    if (possibleMatch) {
      chordType = CHORD_ALIASES[possibleMatch];
    } else {
      return null; // Unknown chord type
    }
  }
  
  // Get intervals for this chord type
  const intervals = CHORD_TYPES[chordType];
  
  if (!intervals) {
    return null;
  }
  
  // Build the notes array
  const notes = buildChordNotes(root, intervals);
  
  return {
    root,
    type: chordType,
    intervals,
    notes,
    voiceCount: intervals.length,
    originalSymbol: chordSymbol.trim()
  };
}

/**
 * Build chord notes from root and intervals
 * @param {string} root - Root note (e.g., 'C', 'F#')
 * @param {Array} intervals - Array of semitone intervals
 * @returns {Array} - Array of note names
 */
function buildChordNotes(root, intervals) {
  const rootSemitone = noteToSemitone(root);
  
  return intervals.map(interval => {
    const noteSemitone = (rootSemitone + interval) % 12;
    return semitoneToNote(rootSemitone, interval);
  });
}

/**
 * Parse a chord progression string into an array of chord objects
 * Examples: "Cmaj7 Dm7 G7 Cmaj7", "C - Am - F - G"
 * 
 * @param {string} progressionString - Space or dash separated chord symbols
 * @returns {Array} - Array of parsed chord objects, or empty array if any chord is invalid
 */
export function parseProgression(progressionString) {
  if (!progressionString || typeof progressionString !== 'string') {
    return [];
  }
  
  // Split by spaces, dashes, commas, or pipes
  const chordSymbols = progressionString
    .split(/[\s\-,|]+/)
    .map(s => s.trim())
    .filter(s => s.length > 0);
  
  if (chordSymbols.length === 0) {
    return [];
  }
  
  // Parse each chord
  const parsedChords = [];
  
  for (const symbol of chordSymbols) {
    const parsed = parseChord(symbol);
    
    if (!parsed) {
      // Invalid chord found - return empty array to indicate error
      return [];
    }
    
    parsedChords.push(parsed);
  }
  
  return parsedChords;
}

/**
 * Validate a chord symbol
 * @param {string} chordSymbol - The chord symbol to validate
 * @returns {boolean} - true if valid, false otherwise
 */
export function isValidChord(chordSymbol) {
  return parseChord(chordSymbol) !== null;
}

/**
 * Find suggestions for an invalid chord symbol
 * @param {string} chordSymbol - The invalid chord symbol
 * @returns {Array} - Array of suggested chord symbols
 */
export function suggestChordCorrections(chordSymbol) {
  if (!chordSymbol || typeof chordSymbol !== 'string') {
    return [];
  }

  const trimmed = chordSymbol.trim();
  const suggestions = [];

  // Common symbol replacements
  // Note: º and ° are now valid for dim7, so we don't replace them
  const replacements = [
    { from: 'ø', to: 'm7b5' },
    { from: '∆', to: 'maj7' },
    { from: 'Δ', to: 'maj7' },
    { from: '△', to: 'maj7' },
    { from: 'MA', to: 'maj' },
    { from: 'Ma', to: 'maj' },
    { from: 'MI', to: 'min' },
    { from: 'Mi', to: 'min' },
    { from: 'MIN', to: 'min' },
    { from: 'Min', to: 'min' },
    { from: 'MAJ', to: 'maj' },
    { from: 'Maj', to: 'maj' },
    { from: 'DOM', to: '' },
    { from: 'Dom', to: '' },
    { from: 'dom', to: '' },
  ];

  // Try each replacement
  for (const { from, to } of replacements) {
    if (trimmed.includes(from)) {
      const suggested = trimmed.replace(new RegExp(from, 'g'), to);
      if (isValidChord(suggested) && !suggestions.includes(suggested)) {
        suggestions.push(suggested);
      }
    }
  }

  // Try common variations
  const variations = [
    trimmed.replace(/o7?$/i, 'dim'),
    trimmed.replace(/o7?$/i, 'dim7'),
    trimmed.replace(/ø7?$/i, 'm7b5'),
    trimmed.replace(/\+/g, 'aug'),
    trimmed.replace(/-/g, 'm'),
    trimmed.replace(/maj$/i, 'M'),
    trimmed.replace(/min$/i, 'm'),
    trimmed.replace(/M$/i, ''),
    trimmed.replace(/m$/i, 'min'),
  ];

  for (const variation of variations) {
    if (isValidChord(variation) && !suggestions.includes(variation)) {
      suggestions.push(variation);
    }
  }

  return suggestions.slice(0, 3); // Return top 3 suggestions
}

/**
 * Validate a progression string
 * @param {string} progressionString - The progression string to validate
 * @returns {Object} - { valid: boolean, error: string|null, chordCount: number, invalidChord: string|null, suggestions: Array }
 */
export function validateProgression(progressionString) {
  if (!progressionString || typeof progressionString !== 'string') {
    return { valid: false, error: 'Progression cannot be empty', chordCount: 0, invalidChord: null, suggestions: [] };
  }

  const trimmed = progressionString.trim();
  if (trimmed.length === 0) {
    return { valid: false, error: 'Progression cannot be empty', chordCount: 0, invalidChord: null, suggestions: [] };
  }

  // Split by spaces, dashes, commas, or pipes
  const chordSymbols = trimmed
    .split(/[\s\-,|]+/)
    .map(s => s.trim())
    .filter(s => s.length > 0);

  // Find first invalid chord
  for (const symbol of chordSymbols) {
    if (!isValidChord(symbol)) {
      const suggestions = suggestChordCorrections(symbol);
      return {
        valid: false,
        error: `Invalid chord: "${symbol}"`,
        chordCount: 0,
        invalidChord: symbol,
        suggestions
      };
    }
  }

  return { valid: true, error: null, chordCount: chordSymbols.length, invalidChord: null, suggestions: [] };
}

