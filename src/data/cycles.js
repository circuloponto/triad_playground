// Cycle definitions: voice movement rules
// Each cycle defines how each voice (root, third, fifth) moves
export const CYCLES = {
  // Cycle 2: Root moves down 2, Third moves down 1, Fifth moves down 1
  2: {
    voices: {
      root: -2,
      third: -1,
      fifth: -1
    }
  },
  3: {
    voices: {
      root: -1,
      third: 0,
      fifth: 0
    }
  },
  4: {
    voices: {
      root: 0,
      third: +1,
      fifth: +1
    }
  },
  5: {
    voices: {
      root: -1,
      third: -1,
      fifth: 0
    }
  },
  6: {
    voices: {
      root: 0,
      third: 0,
      fifth: +1
    }
  },
  7: {
    voices: {
      root: +1,
      third: +1,
      fifth: +2
    }
  },
  // Replace above with your actual cycle rules
};

import { identifyTriadVoices } from '../utils/triadIdentification';

// Apply cycle to current triad degrees
export function applyCycle(currentDegrees, cycle) {
  const { voices } = cycle;
  const scaleLength = 7;
  
  // First, identify which degree is root, third, and fifth
  const triadVoices = identifyTriadVoices(currentDegrees);
  
  if (!triadVoices) {
    // Fallback to old method if identification fails
    const voiceKeys = Object.keys(voices);
    return currentDegrees.map((degree, index) => {
      const voiceKey = voiceKeys[index];
      const delta = voices[voiceKey];
      return ((degree - 1 + delta + scaleLength) % scaleLength) + 1;
    });
  }
  
  // Apply cycle rules to each voice separately
  // IMPORTANT: Preserve the inversion order - don't sort!
  // Each voice moves independently, maintaining its position in the array
  
  // Move each voice according to the cycle rules
  const newRootDegree = ((triadVoices.root - 1 + voices.root + scaleLength) % scaleLength) + 1;
  const newThirdDegree = ((triadVoices.third - 1 + voices.third + scaleLength) % scaleLength) + 1;
  const newFifthDegree = ((triadVoices.fifth - 1 + voices.fifth + scaleLength) % scaleLength) + 1;
  
  // Build result array maintaining the original positions
  // Map each position to its new degree based on which voice was there
  const result = new Array(3);
  result[triadVoices.rootIndex] = newRootDegree;
  result[triadVoices.thirdIndex] = newThirdDegree;
  result[triadVoices.fifthIndex] = newFifthDegree;
  
  return result;
}

// Get next triad degrees using cycle
export function getNextTriadDegrees(currentDegrees, cycle) {
  return applyCycle(currentDegrees, cycle);
}

