// Pre-calculate all triads in a cycle for inspection

import { getNextTriadDegrees } from '../data/cycles';
import { buildTriadFromDegrees } from '../data/triads';
import { getTriadName } from './triadUtils';

/**
 * Calculate all triads in a cycle
 * @param {Object} config - { root, scaleType }
 * @param {Object} cycle - Cycle definition
 * @param {Number} maxSteps - Maximum number of steps to calculate (default: 7 for full cycle)
 * @returns {Array} - Array of triad objects with degrees, notes, and name
 */
export function calculateAllTriadsInCycle(config, cycle, maxSteps = 7) {
  const { root, scaleType } = config;
  const triads = [];
  
  // Start with root triad (degrees 1, 3, 5)
  let currentDegrees = [1, 3, 5];
  
  // Track visited triads to detect cycles
  const visited = new Set();
  
  for (let step = 0; step < maxSteps; step++) {
    // Create a key for this triad (sorted degrees)
    const key = [...currentDegrees].sort((a, b) => a - b).join(',');
    
    // Check if we've seen this triad before (cycle complete)
    if (visited.has(key) && step > 0) {
      break;
    }
    visited.add(key);
    
    // Get notes for current triad
    const notes = buildTriadFromDegrees(currentDegrees, root, scaleType);
    
    // Get triad name
    const name = getTriadName(currentDegrees, root, scaleType);
    
    // Store this triad
    triads.push({
      step: step + 1,
      degrees: [...currentDegrees],
      notes: notes,
      name: name
    });
    
    // Calculate next triad
    currentDegrees = getNextTriadDegrees(currentDegrees, cycle);
  }
  
  return triads;
}

