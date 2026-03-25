// Maps (stringIndex, fret) to audio sample info using MIDI arithmetic
// Handles repitching for notes above the sample range

// Open-string MIDI notes: string 0 = high E (E4), string 5 = low E (E2)
const STRING_BASE_MIDI = [64, 59, 55, 50, 45, 40];

const NOTE_NAMES = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B'];

// All available sample keys
const AVAILABLE_SAMPLES = new Set([
  'E2','F2','Fs2','G2','Gs2','A2','As2','B2',
  'C3','Cs3','D3','Ds3','E3','F3','Fs3','G3','Gs3','A3','As3','B3',
  'C4','Cs4','D4','Ds4','E4','F4','Fs4','G4','Gs4','A4','As4','B4',
  'C5','Cs5','D5'
]);

function midiToKey(midi) {
  const noteName = NOTE_NAMES[midi % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${noteName}${octave}`;
}

/**
 * Get sample info for a given string and fret position.
 * Returns { sampleKey, playbackRate } or null if no usable sample exists.
 * If the exact sample is missing, falls back to a lower octave with repitching.
 */
export function getSampleInfo(stringIndex, fret) {
  const midi = STRING_BASE_MIDI[stringIndex] + fret;
  const key = midiToKey(midi);

  if (AVAILABLE_SAMPLES.has(key)) {
    return { sampleKey: key, playbackRate: 1.0 };
  }

  // Try one octave lower (12 semitones down, playback at 2x speed)
  const lowerKey = midiToKey(midi - 12);
  if (AVAILABLE_SAMPLES.has(lowerKey)) {
    return { sampleKey: lowerKey, playbackRate: 2.0 };
  }

  // Try two octaves lower
  const lowestKey = midiToKey(midi - 24);
  if (AVAILABLE_SAMPLES.has(lowestKey)) {
    return { sampleKey: lowestKey, playbackRate: 4.0 };
  }

  return null;
}

/**
 * Get all unique sample keys that need to be preloaded.
 */
export function getAllSampleKeys() {
  return [...AVAILABLE_SAMPLES];
}
