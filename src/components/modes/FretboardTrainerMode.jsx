import { useState, useEffect, useCallback, useMemo } from 'react';
import { FRETBOARD_NOTES } from '../../data/fretboardManual';
import { CHROMATIC_SCALE, normalizeNote } from '../../utils/musicLogicManual';
import './FretboardTrainerMode.css';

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

const FretboardTrainerMode = ({ onBack }) => {
    const [difficulty, setDifficulty] = useState('mixed'); // easy, mixed, hard
    const [currentQuestion, setCurrentQuestion] = useState(null);
    const [selectedFret, setSelectedFret] = useState(null); // { stringIndex, fretIndex, note }
    const [feedback, setFeedback] = useState('');
    const [score, setScore] = useState({ correct: 0, total: 0 });
    const [hintActive, setHintActive] = useState(false);
    const [isWaiting, setIsWaiting] = useState(false); // Prevent clicks during feedback

    // Function to generate a random interval question
    const generateQuestion = useCallback((diff) => {
        const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        const simpleIntervals = ['b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];
        const intervals1 = ['b3', '3', '4', '5', 'b7', '7'];
        const intervals2 = ['b9', '9', '3', '5', 'b7', '7', '11', 'b13', '13'];

        let root, questionText, answerNote;

        if (diff === 'easy' || (diff === 'mixed' && Math.random() < 0.6)) {
            root = notes[Math.floor(Math.random() * notes.length)];
            const interval = simpleIntervals[Math.floor(Math.random() * simpleIntervals.length)];
            answerNote = getIntervalNote(root, interval);
            questionText = `${interval} of ${root}`;
        } else { // Hard or mixed (40% compound)
            root = notes[Math.floor(Math.random() * notes.length)];
            const int1 = intervals1[Math.floor(Math.random() * intervals1.length)];
            const int2 = intervals2[Math.floor(Math.random() * intervals2.length)];
            const intermediateNote = getIntervalNote(root, int2);
            answerNote = getIntervalNote(intermediateNote, int1);
            questionText = `${int1} of the ${int2} of ${root}`;
        }

        return {
            rootNote: root,
            question: questionText,
            answer: answerNote,
        };
    }, []);

    // Initialize or reset question
    const newQuestion = useCallback(() => {
        const q = generateQuestion(difficulty);
        setCurrentQuestion(q);
        setSelectedFret(null);
        setFeedback('');
        setHintActive(false);
        setIsWaiting(false);
    }, [generateQuestion, difficulty]);

    useEffect(() => {
        newQuestion();
    }, [newQuestion]);

    // Check if a fret contains the root note
    const isRootNote = useCallback((stringIndex, fretIndex) => {
        if (!currentQuestion) return false;
        const note = FRETBOARD_NOTES[stringIndex][fretIndex];
        return normalizeNote(note) === normalizeNote(currentQuestion.rootNote);
    }, [currentQuestion]);

    // Check if a fret contains the answer note (for hints)
    const isAnswerNote = useCallback((stringIndex, fretIndex) => {
        if (!currentQuestion) return false;
        const note = FRETBOARD_NOTES[stringIndex][fretIndex];
        return normalizeNote(note) === normalizeNote(currentQuestion.answer);
    }, [currentQuestion]);

    // Fretboard click handler
    const handleFretClick = useCallback((stringIndex, fretIndex) => {
        if (!currentQuestion || isWaiting) return;

        const note = FRETBOARD_NOTES[stringIndex][fretIndex];
        const normalizedClickedNote = normalizeNote(note);
        const isCorrect = normalizedClickedNote === currentQuestion.answer;

        setSelectedFret({ stringIndex, fretIndex, note });
        setFeedback(isCorrect ? 'Correct!' : `Incorrect. The answer is ${currentQuestion.answer}`);
        setIsWaiting(true);

        setScore(prev => ({
            correct: prev.correct + (isCorrect ? 1 : 0),
            total: prev.total + 1
        }));

        // Move to next question after a short delay
        setTimeout(() => {
            newQuestion();
        }, 1500);
    }, [currentQuestion, newQuestion, isWaiting]);

    // Get CSS class for a fret
    const getFretClass = useCallback((stringIndex, fretIndex) => {
        const classes = ['fret'];
        
        // Highlight root notes
        if (isRootNote(stringIndex, fretIndex)) {
            classes.push('highlighted-root');
        }
        
        // Highlight answer notes if hint is active
        if (hintActive && isAnswerNote(stringIndex, fretIndex)) {
            classes.push('highlighted-answer');
        }
        
        // Highlight selected fret with correct/incorrect feedback
        if (selectedFret && selectedFret.stringIndex === stringIndex && selectedFret.fretIndex === fretIndex) {
            const isCorrect = normalizeNote(selectedFret.note) === currentQuestion?.answer;
            classes.push(isCorrect ? 'selected-correct' : 'selected-incorrect');
        }
        
        return classes.join(' ');
    }, [isRootNote, isAnswerNote, hintActive, selectedFret, currentQuestion]);

    // Check if note should be displayed
    const shouldShowNote = useCallback((stringIndex, fretIndex) => {
        return isRootNote(stringIndex, fretIndex) || 
               (hintActive && isAnswerNote(stringIndex, fretIndex)) ||
               (selectedFret && selectedFret.stringIndex === stringIndex && selectedFret.fretIndex === fretIndex);
    }, [isRootNote, isAnswerNote, hintActive, selectedFret]);

    return (
        <div className="fretboard-trainer">
            <div className="trainer-header">
                <h1>Fretboard Trainer</h1>
            </div>

            <div className="trainer-controls">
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
                <button className="hint-btn" onClick={() => setHintActive(prev => !prev)}>
                    {hintActive ? 'Hide Hint' : 'Show Hint'}
                </button>
                <button className="skip-btn" onClick={newQuestion}>
                    Skip Question
                </button>
            </div>

            <div className="question-display">
                {currentQuestion && (
                    <>
                        <p className="question-text">What's the <span className="interval-highlight">{currentQuestion.question}</span>?</p>
                        <p className="instruction-text">Click on the fretboard to answer</p>
                        {feedback && <p className={`feedback ${feedback.includes('Correct') ? 'correct' : 'incorrect'}`}>{feedback}</p>}
                    </>
                )}
            </div>

            <div className="score-display">
                <div className="score-item">
                    <span className="score-label">Correct</span>
                    <span className="score-value">{score.correct}</span>
                </div>
                <div className="score-item">
                    <span className="score-label">Total</span>
                    <span className="score-value">{score.total}</span>
                </div>
                <div className="score-item">
                    <span className="score-label">Accuracy</span>
                    <span className="score-value">{score.total > 0 ? Math.round((score.correct / score.total) * 100) : 0}%</span>
                </div>
            </div>

            {/* Fretboard */}
            <div className="fretboard">
                {FRETBOARD_NOTES.map((string, stringIndex) => (
                    <div key={stringIndex} className="string">
                        {string.map((note, fretIndex) => (
                            <div
                                key={fretIndex}
                                className={getFretClass(stringIndex, fretIndex)}
                                onClick={() => handleFretClick(stringIndex, fretIndex)}
                            >
                                {shouldShowNote(stringIndex, fretIndex) && (
                                    <span className="note">{normalizeNote(note)}</span>
                                )}
                            </div>
                        ))}
                    </div>
                ))}
            </div>

            <div className="trainer-help">
                <h3>How to Play</h3>
                <ul>
                    <li>Yellow notes show the reference note</li>
                    <li>Click any fret to answer the interval question</li>
                    <li>Use "Show Hint" to reveal the answer notes in green</li>
                    <li>Green = correct, Red = incorrect</li>
                </ul>
            </div>
        </div>
    );
};

export default FretboardTrainerMode;

