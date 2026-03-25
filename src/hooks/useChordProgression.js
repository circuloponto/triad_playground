import { useState, useCallback } from 'react';
import { getNextChordPosition, generateChordSequence } from '../utils/chordProgression';
import { FRETBOARD_DATA } from '../utils/fretboardData';

const DEFAULT_BOUNDS = { minFret: 0, maxFret: 17 };

export function useChordProgression() {
  const [currentPosition, setCurrentPosition] = useState(null);
  const [currentDegrees, setCurrentDegrees] = useState([1, 3, 5]); // Starting triad
  const [currentStringSet, setCurrentStringSet] = useState([5, 4, 3]); // Default: G, B, high E
  const [direction, setDirection] = useState('ascending');
  const [config, setConfig] = useState({
    root: 'C',
    scaleType: 'major',
    triadType: 'major'
  });

  const state = {
    currentStringSet,
    direction,
    bounds: DEFAULT_BOUNDS,
    fretboard: FRETBOARD_DATA
  };

  const getNextPosition = useCallback((cycle) => {
    if (!currentPosition) return null;

    const nextPos = getNextChordPosition(
      currentPosition,
      currentDegrees,
      cycle,
      config,
      state
    );

    if (nextPos) {
      setCurrentPosition(nextPos.positions);
      setCurrentDegrees(nextPos.degrees);
      setCurrentStringSet(nextPos.stringSet);
    }

    return nextPos;
  }, [currentPosition, currentDegrees, config, currentStringSet, direction]);

  const generateSequence = useCallback((sequence) => {
    if (!currentPosition) return [];

    return generateChordSequence(
      currentPosition,
      currentDegrees,
      sequence,
      config,
      state
    );
  }, [currentPosition, currentDegrees, config, currentStringSet, direction]);

  const initializePosition = useCallback((position, degrees, stringSet) => {
    setCurrentPosition(position);
    setCurrentDegrees(degrees);
    setCurrentStringSet(stringSet);
  }, []);

  return {
    currentPosition,
    currentDegrees,
    currentStringSet,
    direction,
    setDirection,
    config,
    setConfig,
    getNextPosition,
    generateSequence,
    initializePosition
  };
}

