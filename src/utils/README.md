# Chord Progression System

## Overview
This system implements Mick Goodrick's cycle-based chord progressions with fretboard position mapping.

## Key Features
- **Minimal Movement**: Always chooses positions that minimize movement from current position
- **String Set Management**: Stays on same string set until impossible, then switches based on direction
- **Flexible Cycles**: Supports user-defined cycle rules for voice movement
- **Future-Proof**: Designed to handle triads, 7th chords, and beyond

## Data Structures

### Cycles (`src/data/cycles.js`)
Define cycle rules as objects with voice deltas:
```javascript
const CYCLES = {
  2: {
    voices: {
      root: -1,   // Root lowers by 1 scale degree
      third: 0,   // Third stays same
      fifth: 1    // Fifth advances by 1 scale degree
    }
  }
};
```

### Scales (`src/data/scales.js`)
Scale definitions and utilities for note conversion.

### Triads (`src/data/triads.js`)
Triad definitions and building functions.

## Usage

### Basic Usage
```javascript
import { getNextChordPosition } from './utils/chordProgression';
import { useChordProgression } from './hooks/useChordProgression';

// In your component
const {
  currentPosition,
  getNextPosition,
  initializePosition
} = useChordProgression();

// Initialize starting position
initializePosition(
  [{ string: 5, fret: 3, note: 'C' }, ...], // positions
  [1, 3, 5], // scale degrees
  [5, 4, 3]  // string set
);

// Get next position
const next = getNextPosition(cycle);
```

### Generating Sequences
```javascript
import { generateChordSequence } from './utils/chordProgression';

const sequence = [
  { cycle: cycles[2], steps: 2 },
  { cycle: cycles[7], steps: 3 }
];

const positions = generateChordSequence(
  initialPosition,
  initialDegrees,
  sequence,
  config,
  state
);
```

## Algorithm Flow

1. **Calculate Next Degrees**: Apply cycle rules to current scale degrees
2. **Get Notes**: Convert degrees to note names using scale
3. **Find Positions**: Search for valid positions on current string set
4. **Choose Best**: Select position with minimal movement
5. **Switch Sets**: If no positions found, move to next string set based on direction
6. **Repeat**: Continue until sequence complete or impossible

## Configuration

```javascript
const config = {
  root: 'C',           // Root note
  scaleType: 'major',  // Scale type
  triadType: 'major'   // Triad type
};

const state = {
  currentStringSet: [5, 4, 3], // Current string set
  direction: 'ascending',      // or 'descending'
  bounds: { minFret: 0, maxFret: 17 },
  fretboard: FRETBOARD_DATA
};
```

