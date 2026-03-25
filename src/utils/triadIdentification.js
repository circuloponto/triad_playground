// Identify triad structure (root, third, fifth) from scale degrees
// Handles inversions by identifying which degree is which voice

/**
 * Identify which degree is root, third, or fifth
 * @param {Array} degrees - Scale degrees like [1, 3, 5] or [3, 5, 1] (inversion)
 * @returns {Object} - { root: degree, third: degree, fifth: degree }
 */
export function identifyTriadVoices(degrees) {
  if (!degrees || degrees.length !== 3) {
    return null;
  }
  
  // Sort degrees to find the pattern
  const sortedDegrees = [...degrees].sort((a, b) => a - b);
  
  // In a diatonic triad, the degrees are always:
  // Root, Root+2, Root+4 (mod 7, but accounting for wrapping)
  // Examples: [1,3,5], [2,4,6], [3,5,7], [4,6,1], [5,7,2], [6,1,3], [7,2,4]
  
  // Find which degree is the root by checking all possibilities
  for (let possibleRoot = 1; possibleRoot <= 7; possibleRoot++) {
    const third = ((possibleRoot + 1) % 7) + 1; // Root + 2 scale steps
    const fifth = ((possibleRoot + 3) % 7) + 1; // Root + 4 scale steps
    
    const expectedTriad = [possibleRoot, third, fifth].sort((a, b) => a - b);
    
    if (JSON.stringify(expectedTriad) === JSON.stringify(sortedDegrees)) {
      // Found the root! Now identify which position in the original array is which
      const rootIndex = degrees.indexOf(possibleRoot);
      const thirdIndex = degrees.indexOf(third);
      const fifthIndex = degrees.indexOf(fifth);
      
      return {
        root: possibleRoot,
        third: third,
        fifth: fifth,
        rootIndex: rootIndex,
        thirdIndex: thirdIndex,
        fifthIndex: fifthIndex
      };
    }
  }
  
  // Fallback: assume first degree is root (shouldn't happen with valid triads)
  return {
    root: degrees[0],
    third: degrees[1],
    fifth: degrees[2],
    rootIndex: 0,
    thirdIndex: 1,
    fifthIndex: 2
  };
}

/**
 * Build triad degrees from root, third, fifth (in correct order)
 * @param {Number} rootDegree - Root scale degree
 * @param {Number} thirdDegree - Third scale degree
 * @param {Number} fifthDegree - Fifth scale degree
 * @returns {Array} - [root, third, fifth] in ascending order
 */
export function buildTriadDegreesFromVoices(rootDegree, thirdDegree, fifthDegree) {
  return [rootDegree, thirdDegree, fifthDegree].sort((a, b) => a - b);
}

