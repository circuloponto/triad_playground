// Utilities for triad naming and display

import { getScaleDegreeNote, noteToSemitone, SCALES } from '../data/scales';
import { TRIADS } from '../data/triads';

/**
 * Get triad name from scale degrees
 * @param {Array} degrees - Scale degrees like [1, 3, 5] (can be in any order due to inversions)
 * @param {String} root - Root note name of the scale
 * @param {String} scaleType - Scale type ('major' or 'minor')
 * @returns {String} - Triad name like "C" or "Dm" or "B°"
 */
export function getTriadName(degrees, root, scaleType) {
  if (!degrees || degrees.length < 3) return '';
  
  // Find which degree is the root (1st degree of the scale)
  // The degrees array might be in any order due to inversions
  const rootDegreeIndex = degrees.indexOf(1);
  
  // If degree 1 is not found, find the lowest degree (which would be the root)
  // In a triad, the root is always the lowest scale degree
  let rootDegree = Math.min(...degrees);
  
  // But wait - if we have [7, 2, 4], the root should be 7 (B in C major)
  // Actually, we need to find which degree represents the root of the triad
  // The triad root is the degree that, when you build a triad from it, gives you these three degrees
  
  // For diatonic triads in a scale:
  // - Triad on degree 1 uses degrees [1, 3, 5]
  // - Triad on degree 2 uses degrees [2, 4, 6]
  // - Triad on degree 3 uses degrees [3, 5, 7]
  // - Triad on degree 4 uses degrees [4, 6, 1]
  // - Triad on degree 5 uses degrees [5, 7, 2]
  // - Triad on degree 6 uses degrees [6, 1, 3]
  // - Triad on degree 7 uses degrees [7, 2, 4]
  
  // So we need to find which degree, when used as a root, produces these three degrees
  let triadRootDegree = null;
  
  // Check each possible root degree
  for (let possibleRoot = 1; possibleRoot <= 7; possibleRoot++) {
    const triadDegrees = [
      possibleRoot,
      ((possibleRoot + 1) % 7) + 1, // third (skip one degree)
      ((possibleRoot + 3) % 7) + 1   // fifth (skip three degrees)
    ];
    
    // Check if our degrees match (in any order)
    const sortedTriad = [...triadDegrees].sort((a, b) => a - b);
    const sortedGiven = [...degrees].sort((a, b) => a - b);
    
    if (JSON.stringify(sortedTriad) === JSON.stringify(sortedGiven)) {
      triadRootDegree = possibleRoot;
      break;
    }
  }
  
  // If we couldn't find it, use the minimum degree as fallback
  if (!triadRootDegree) {
    triadRootDegree = Math.min(...degrees);
  }
  
  // Get the root note of the triad
  const triadRootNote = getScaleDegreeNote(root, scaleType, triadRootDegree);
  
  // Determine quality based on the root degree in the scale
  // In major scale: degrees 1, 4, 5 = major; 2, 3, 6 = minor; 7 = diminished
  // In minor scale: degrees 3, 6, 7 = major; 1, 4, 5 = minor; 2 = diminished
  let quality = '';
  if (scaleType === 'major') {
    if (triadRootDegree === 1 || triadRootDegree === 4 || triadRootDegree === 5) {
      quality = 'major';
    } else if (triadRootDegree === 2 || triadRootDegree === 3 || triadRootDegree === 6) {
      quality = 'minor';
    } else if (triadRootDegree === 7) {
      quality = 'diminished';
    }
  } else if (scaleType === 'minor') {
    if (triadRootDegree === 3 || triadRootDegree === 6 || triadRootDegree === 7) {
      quality = 'major';
    } else if (triadRootDegree === 1 || triadRootDegree === 4 || triadRootDegree === 5) {
      quality = 'minor';
    } else if (triadRootDegree === 2) {
      quality = 'diminished';
    }
  }
  
  if (quality === 'major') {
    return triadRootNote;
  } else if (quality === 'minor') {
    return `${triadRootNote}m`;
  } else if (quality === 'diminished') {
    return `${triadRootNote}°`;
  } else if (quality === 'augmented') {
    return `${triadRootNote}+`;
  }
  
  return triadRootNote;
}

/**
 * Format notes array for display
 * @param {Array} notes - Array of note names
 * @returns {String} - Formatted string like "C, E, G"
 */
export function formatNotes(notes) {
  if (!notes || notes.length === 0) return '';
  return notes.join(', ');
}

