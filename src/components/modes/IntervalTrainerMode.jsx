import { useState, useMemo, useCallback } from 'react';
import { CHROMATIC_SCALE, normalizeNote } from '../../utils/musicLogicManual';
import './IntervalTrainerMode.css';

// Interval definitions with semitone values
const INTERVALS = {
    'R': 0, '1': 0,
    'b2': 1, 'm2': 1,
    '2': 2, 'M2': 2,
    'b3': 3, 'm3': 3,
    '3': 4, 'M3': 4,
    '4': 5, 'P4': 5,
    'b5': 6, '#4': 6, 'TT': 6,
    '5': 7, 'P5': 7,
    'b6': 8, '#5': 8,
    '6': 9, 'M6': 9,
    'b7': 10, 'm7': 10,
    '7': 11, 'M7': 11,
    'b9': 1, // b9 = b2 (octave equivalent)
    '9': 2,  // 9 = 2
    '#9': 3, // #9 = b3
    '11': 5, // 11 = 4
    '#11': 6, // #11 = b5
    'b13': 8, // b13 = b6
    '13': 9,  // 13 = 6
};

// Calculate note from root + interval
const getIntervalNote = (root, interval) => {
    const normalizedRoot = normalizeNote(root);
    const rootIndex = CHROMATIC_SCALE.indexOf(normalizedRoot);
    if (rootIndex === -1) return null;
    
    const semitones = INTERVALS[interval];
    if (semitones === undefined) return null;
    
    const targetIndex = (rootIndex + semitones) % 12;
    return CHROMATIC_SCALE[targetIndex];
};

// Generate a simple question: "What's the [interval] of [note]?"
const generateSimpleQuestion = () => {
    const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const simpleIntervals = ['b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];
    
    const root = notes[Math.floor(Math.random() * notes.length)];
    const interval = simpleIntervals[Math.floor(Math.random() * simpleIntervals.length)];
    const answer = getIntervalNote(root, interval);
    
    return {
        question: `${interval} of ${root}`,
        answer,
        difficulty: 1
    };
};

// Generate a compound question: "What's the [interval] of the [interval] of [note]?"
const generateCompoundQuestion = () => {
    const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const intervals1 = ['b3', '3', '4', '5', 'b7', '7'];
    const intervals2 = ['b9', '9', '3', '5', 'b7', '7', '11', 'b13', '13'];
    
    const root = notes[Math.floor(Math.random() * notes.length)];
    const interval1 = intervals1[Math.floor(Math.random() * intervals1.length)];
    const interval2 = intervals2[Math.floor(Math.random() * intervals2.length)];
    
    // First get the intermediate note
    const intermediateNote = getIntervalNote(root, interval2);
    // Then get the final answer
    const answer = getIntervalNote(intermediateNote, interval1);
    
    return {
        question: `${interval1} of the ${interval2} of ${root}`,
        answer,
        difficulty: 2
    };
};

// Generate puzzle grid
const generatePuzzle = (size = 4, difficulty = 'mixed') => {
    const cells = [];
    for (let i = 0; i < size * size; i++) {
        let questionData;
        if (difficulty === 'easy') {
            questionData = generateSimpleQuestion();
        } else if (difficulty === 'hard') {
            questionData = generateCompoundQuestion();
        } else {
            // Mixed: 60% simple, 40% compound
            questionData = Math.random() < 0.6 ? generateSimpleQuestion() : generateCompoundQuestion();
        }
        
        cells.push({
            id: i,
            ...questionData,
            userAnswer: '',
            isCorrect: null,
            isRevealed: false
        });
    }
    return cells;
};

const IntervalTrainerMode = ({ onBack }) => {
    const [gridSize, setGridSize] = useState(4);
    const [difficulty, setDifficulty] = useState('mixed');
    const [puzzle, setPuzzle] = useState(() => generatePuzzle(4, 'mixed'));
    const [selectedCell, setSelectedCell] = useState(null);
    const [score, setScore] = useState({ correct: 0, total: 0 });
    const [gameComplete, setGameComplete] = useState(false);
    
    // Generate new puzzle
    const newPuzzle = useCallback(() => {
        setPuzzle(generatePuzzle(gridSize, difficulty));
        setSelectedCell(null);
        setScore({ correct: 0, total: 0 });
        setGameComplete(false);
    }, [gridSize, difficulty]);
    
    // Handle cell click
    const handleCellClick = (cellId) => {
        if (puzzle[cellId].isRevealed) return;
        setSelectedCell(cellId);
    };
    
    // Handle answer submission
    const handleAnswer = (answer) => {
        if (selectedCell === null) return;
        
        const cell = puzzle[selectedCell];
        const normalizedAnswer = normalizeNote(answer.trim());
        const isCorrect = normalizedAnswer === cell.answer;
        
        setPuzzle(prev => prev.map((c, idx) => 
            idx === selectedCell 
                ? { ...c, userAnswer: answer, isCorrect, isRevealed: true }
                : c
        ));
        
        setScore(prev => ({
            correct: prev.correct + (isCorrect ? 1 : 0),
            total: prev.total + 1
        }));
        
        setSelectedCell(null);
        
        // Check if puzzle is complete
        const newRevealed = puzzle.filter(c => c.isRevealed).length + 1;
        if (newRevealed === puzzle.length) {
            setGameComplete(true);
        }
    };
    
    // Handle note button click
    const handleNoteClick = (note) => {
        handleAnswer(note);
    };
    
    // Calculate completion percentage
    const completionPercent = Math.round((puzzle.filter(c => c.isRevealed).length / puzzle.length) * 100);
    const accuracyPercent = score.total > 0 ? Math.round((score.correct / score.total) * 100) : 0;
    
    return (
        <div className="interval-trainer">
            <div className="trainer-header">
                <h1>Interval Puzzle</h1>
            </div>
            
            <div className="trainer-controls">
                <div className="control-group">
                    <label>Grid Size:</label>
                    <div className="button-group">
                        {[3, 4, 5].map(size => (
                            <button 
                                key={size}
                                className={gridSize === size ? 'active' : ''}
                                onClick={() => setGridSize(size)}
                            >
                                {size}×{size}
                            </button>
                        ))}
                    </div>
                </div>
                
                <div className="control-group">
                    <label>Difficulty:</label>
                    <div className="button-group">
                        <button 
                            className={difficulty === 'easy' ? 'active' : ''}
                            onClick={() => setDifficulty('easy')}
                        >
                            Easy
                        </button>
                        <button 
                            className={difficulty === 'mixed' ? 'active' : ''}
                            onClick={() => setDifficulty('mixed')}
                        >
                            Mixed
                        </button>
                        <button 
                            className={difficulty === 'hard' ? 'active' : ''}
                            onClick={() => setDifficulty('hard')}
                        >
                            Hard
                        </button>
                    </div>
                </div>
                
                <button className="new-puzzle-btn" onClick={newPuzzle}>
                    New Puzzle
                </button>
            </div>
            
            <div className="score-display">
                <div className="score-item">
                    <span className="score-label">Progress</span>
                    <span className="score-value">{completionPercent}%</span>
                </div>
                <div className="score-item">
                    <span className="score-label">Accuracy</span>
                    <span className="score-value">{accuracyPercent}%</span>
                </div>
                <div className="score-item">
                    <span className="score-label">Score</span>
                    <span className="score-value">{score.correct}/{score.total}</span>
                </div>
            </div>
            
            {gameComplete && (
                <div className="game-complete">
                    🎉 Puzzle Complete! Accuracy: {accuracyPercent}%
                </div>
            )}
            
            <div 
                className="puzzle-grid"
                style={{ 
                    gridTemplateColumns: `repeat(${gridSize}, 1fr)`,
                    gridTemplateRows: `repeat(${gridSize}, 1fr)`
                }}
            >
                {puzzle.map((cell) => (
                    <div 
                        key={cell.id}
                        className={`puzzle-cell ${
                            cell.isRevealed 
                                ? (cell.isCorrect ? 'correct' : 'incorrect') 
                                : ''
                        } ${selectedCell === cell.id ? 'selected' : ''} ${
                            cell.difficulty === 2 ? 'hard' : ''
                        }`}
                        onClick={() => handleCellClick(cell.id)}
                    >
                        {cell.isRevealed ? (
                            <div className="cell-revealed">
                                <span className="cell-answer">{cell.answer}</span>
                                {!cell.isCorrect && (
                                    <span className="cell-user-answer">You: {cell.userAnswer || '?'}</span>
                                )}
                            </div>
                        ) : (
                            <div className="cell-question">
                                <span className="question-text">{cell.question}</span>
                                {cell.difficulty === 2 && <span className="difficulty-badge">★</span>}
                            </div>
                        )}
                    </div>
                ))}
            </div>
            
            {selectedCell !== null && (
                <div className="answer-panel">
                    <div className="answer-prompt">
                        <span className="prompt-question">{puzzle[selectedCell].question}</span>
                        <span className="prompt-instruction">Select the answer:</span>
                    </div>
                    <div className="note-buttons">
                        {CHROMATIC_SCALE.map(note => (
                            <button 
                                key={note}
                                className="note-btn"
                                onClick={() => handleNoteClick(note)}
                            >
                                {note}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            
            <div className="trainer-help">
                <h3>How to Play</h3>
                <ul>
                    <li>Click on a cell to see the interval question</li>
                    <li>Select the correct note from the buttons below</li>
                    <li>Green = correct, Red = incorrect</li>
                    <li>★ indicates harder compound interval questions</li>
                </ul>
                <h3>Interval Reference</h3>
                <div className="interval-reference">
                    <span>b2=1</span>
                    <span>2=2</span>
                    <span>b3=3</span>
                    <span>3=4</span>
                    <span>4=5</span>
                    <span>b5=6</span>
                    <span>5=7</span>
                    <span>b6=8</span>
                    <span>6=9</span>
                    <span>b7=10</span>
                    <span>7=11</span>
                </div>
            </div>
        </div>
    );
};

export default IntervalTrainerMode;

