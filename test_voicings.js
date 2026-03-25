
import { Note, Interval } from '@tonaljs/tonal';
import { findVoicings, getChordNotes, getAllNotePositions, VOICING_DICTIONARY } from './src/utils/guitarTheory.js';

// Run manual tests
console.log("Testing Guitar Theory Logic...");

function test(root, type, voicingName) {
    console.log(`\n--- Testing ${root} ${type} ---`);

    // 1. Test Note Collection
    const notes = getChordNotes(root, type);
    console.log(`1. Notes: ${notes.join(' - ')}`);

    // 2. Test Universe Positions
    const allPositions = getAllNotePositions(notes);
    console.log(`2. Universe Positions found: ${allPositions.length}`);
    if (allPositions.length > 0) {
        // Show first few
        console.log(`   Sample: ${allPositions.slice(0, 3).map(p => `S${p.string}:F${p.fret}(${p.note})`).join(', ')}...`);
    } else {
        console.log("   ❌ No universe positions found! Check FRETBOARD_DATA.");
    }

    // 3. Test Voicings
    console.log(`3. Voicing [${voicingName}]:`);
    const results = findVoicings(root, type, voicingName);
    if (results.length === 0) {
        console.log("   ❌ No voicings found.");
    } else {
        console.log(`   ✅ Found ${results.length} positions.`);
        results.forEach((res, i) => {
            const fretString = res.positions.map(p => `S${p.string}:F${p.fret}(${p.note})`).join(' ');
            console.log(`      ${i + 1}. Avg: ${res.avgFret.toFixed(1)} | ${fretString}`);
        });
    }
}

// Test cases based on user report
test('C', 'major', 'Drop 2 (Root Position)');
test('A', 'minor', 'Shell (E String Root)');
