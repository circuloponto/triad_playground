# Chord Progression Logic - Current State Guide

## 🎯 What We're Trying to Achieve

Find the next triad position on the fretboard that:
1. **Follows cycle rules** - Correctly applies cycle transformation to get next triad notes
2. **Stays near initial position** - Remains within ~4 frets horizontally of where the user started
3. **Moves in correct direction** - Ascends or descends based on user's direction choice
4. **Switches string sets when needed** - When hitting fret limits (fret 0 for descending, fret 18 for ascending)
5. **Allows any inversion** - Can find any valid inversion of the triad, not restricted to one pattern

## ✅ What's Currently Working

- ✅ Cycle rules are applied correctly to get next triad notes
- ✅ Triad identification works (identifies root, third, fifth)
- ✅ String set switching happens when limits are reached
- ✅ Current triad is found on new string set with preserved inversion
- ✅ Fret span filtering works (3 frets for normal triads, 5 for diminished)
- ✅ Direction filtering works (ascending/descending)

## ❌ What's NOT Working

### Main Problem: Positions Being Rejected When They Should Be Valid

**Issue**: When switching string sets, the algorithm finds positions but rejects them even though:
- They exist on the fretboard
- They're within the 4-fret range of the initial position
- They're valid inversions of the next triad

**Symptoms**:
- Console shows: "⚠️ Positions on new string set are outside area"
- Only finds one triad when multiple should be available
- User can see valid positions on the fretboard that aren't being selected

### Current Flow When Switching String Sets

1. ✅ Finds current triad on new string set (preserves inversion)
2. ✅ Applies cycle rules to get next triad notes
3. ✅ Finds all positions for next triad on new string set (all inversions)
4. ✅ Filters by fret span (2 or 5 frets)
5. ✅ Filters by direction (ascending/descending)
6. ❌ **Filters by area** - THIS IS WHERE IT FAILS
   - Checks if position is within 4 frets of initial position
   - Rejects positions that should be valid

## 🔍 Current Area Filtering Logic

### For Current String Set:
```javascript
initialFrets = [minFret, ..., maxFret]  // e.g., [10, 12, 13]
initialRange = [minFret - 4, maxFret + 4]  // e.g., [6, 17]
Check: Does position's fret range overlap with initialRange?
```

### For New String Set:
```javascript
Same logic as above
Also checks: Is any fret in position within 4 frets of any initial fret?
```

## 🤔 Key Questions

1. **Is the overlap calculation correct?**
   - Are we comparing the right ranges?
   - Is the logic `!(posMaxFret < initialRangeMin || posMinFret > initialRangeMax)` correct?

2. **Are we using the right initial position?**
   - Should we compare to the initial position or the current position?
   - User said: "stay near the initial position area"

3. **Is 4 frets the right tolerance?**
   - User changed from 2 to 4 frets
   - Maybe we need even more tolerance when switching string sets?

4. **Should we be more lenient when switching string sets?**
   - When on the same string set: strict area filtering
   - When switching string sets: more lenient area filtering?

## 📊 Example Scenario

**Initial Position**: 
- Strings: [3, 2, 1] 
- Frets: [10, 12, 13]
- Range: [6, 17] (with 4-fret deviation)

**Next Triad** (after cycle rules):
- Notes: [C, E, G] (example)
- Should be found on strings [4, 3, 2] or [3, 2, 1]
- Should be within frets [6, 17] range

**What's happening**:
- Algorithm finds positions but rejects them
- Console shows they're "outside area"
- But user can see valid positions on fretboard

## 🛠️ Next Steps to Debug

1. **Add detailed logging**:
   - Log ALL positions found by `findChordPositions`
   - Log why each position passes/fails area filter
   - Show exact fret ranges being compared

2. **Verify area calculation**:
   - Print initial position frets clearly
   - Print candidate position frets clearly  
   - Show the overlap calculation step-by-step
   - Show why positions are being rejected

3. **Test with specific example**:
   - Pick a known initial position
   - Pick a known next position that should be valid
   - Trace through the algorithm to see where it fails

4. **Consider different logic for string set switching**:
   - Maybe when switching string sets, we should be more lenient
   - Or use a different area calculation method

## 💡 Potential Solutions

1. **Increase tolerance when switching string sets** - Use 6-8 frets instead of 4
2. **Use different area check** - Compare average frets instead of ranges
3. **Remove area filtering when switching** - Only filter by span and direction
4. **Fix the overlap calculation** - Maybe the logic is wrong
