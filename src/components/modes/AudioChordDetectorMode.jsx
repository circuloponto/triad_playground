import { useState, useRef, useCallback, useEffect } from 'react';
import { FRETBOARD_NOTES } from '../../data/fretboardManual';
import { normalizeNote, generateAllVoicings } from '../../utils/musicLogicManual';
import { CHORD_TYPES } from '../../data/chordsManual';
import './AudioChordDetectorMode.css';

// Basic Pitch imports
import { BasicPitch, addPitchBendsToNoteEvents, noteFramesToTime, outputToNotesPoly } from '@spotify/basic-pitch';

// Model URL - points to the model.json in public folder
const MODEL_URL = '/model/model.json';

// The 12 pitch classes
const PITCH_CLASSES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// MIDI note to pitch class name
const midiToPitchClass = (midiNote) => {
    return PITCH_CLASSES[midiNote % 12];
};

const AudioChordDetectorMode = ({ onBack }) => {
    const [isRecording, setIsRecording] = useState(false);
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [isModelLoading, setIsModelLoading] = useState(false);
    const [modelLoaded, setModelLoaded] = useState(false);
    const [recordingProgress, setRecordingProgress] = useState(0);
    const [analysisProgress, setAnalysisProgress] = useState(0);
    const [detectedChord, setDetectedChord] = useState(null);
    const [detectedNotes, setDetectedNotes] = useState([]);
    const [rawDetectedNotes, setRawDetectedNotes] = useState([]);
    const [voicings, setVoicings] = useState([]);
    const [voicingIndex, setVoicingIndex] = useState(0);
    const [recordDuration, setRecordDuration] = useState(2);
    const [confidenceThreshold, setConfidenceThreshold] = useState(0.5);
    const [statusMessage, setStatusMessage] = useState('Loading AI model...');

    const basicPitchRef = useRef(null);
    const recordedBufferRef = useRef(null);

    // Semitone to interval name mapping
    const SEMITONE_TO_INTERVAL = {
        0: 'R', 1: 'b2', 2: '2', 3: 'b3', 4: '3', 5: '4',
        6: 'b5', 7: '5', 8: 'b6', 9: '6', 10: 'b7', 11: '7'
    };

    // Initialize Basic Pitch model on mount
    useEffect(() => {
        const loadModel = async () => {
            setIsModelLoading(true);
            setStatusMessage('Loading Spotify Basic Pitch AI model (~15MB)...');
            
            try {
                // Create BasicPitch with model URL
                basicPitchRef.current = new BasicPitch(MODEL_URL);
                // Wait for model to load by accessing the model property
                await basicPitchRef.current.model;
                setModelLoaded(true);
                setStatusMessage('AI model loaded! Click "Record" and strum a chord.');
            } catch (error) {
                console.error('Failed to load Basic Pitch model:', error);
                setStatusMessage(`Failed to load AI model: ${error.message}. Please refresh the page.`);
            } finally {
                setIsModelLoading(false);
            }
        };

        loadModel();

        return () => {
            basicPitchRef.current = null;
        };
    }, []);

    // Record audio at 22050 Hz (required by Basic Pitch)
    const recordAudio = useCallback(async () => {
        return new Promise(async (resolve, reject) => {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ 
                    audio: { 
                        echoCancellation: false,
                        noiseSuppression: false,
                        autoGainControl: false,
                    } 
                });

                // Use 22050 Hz sample rate as required by Basic Pitch
                const audioContext = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 22050 });
                const totalSamples = Math.floor(audioContext.sampleRate * recordDuration);
                const recordedData = new Float32Array(totalSamples);
                let recordedSamples = 0;

                const source = audioContext.createMediaStreamSource(stream);
                const processor = audioContext.createScriptProcessor(4096, 1, 1);

                const progressInterval = setInterval(() => {
                    setRecordingProgress(prev => Math.min(prev + (100 / (recordDuration * 10)), 100));
                }, 100);

                processor.onaudioprocess = (e) => {
                    const inputData = e.inputBuffer.getChannelData(0);
                    const samplesToRecord = Math.min(inputData.length, totalSamples - recordedSamples);
                    
                    for (let i = 0; i < samplesToRecord; i++) {
                        recordedData[recordedSamples + i] = inputData[i];
                    }
                    recordedSamples += samplesToRecord;
                };

                source.connect(processor);
                processor.connect(audioContext.destination);

                await new Promise(r => setTimeout(r, recordDuration * 1000));

                clearInterval(progressInterval);
                setRecordingProgress(100);
                processor.disconnect();
                source.disconnect();
                stream.getTracks().forEach(track => track.stop());

                if (audioContext.state !== 'closed') {
                    await audioContext.close();
                }

                resolve(recordedData);

            } catch (error) {
                reject(error);
            }
        });
    }, [recordDuration]);

    // Analyze with Basic Pitch
    const analyzeWithBasicPitch = useCallback(async (audioData) => {
        if (!basicPitchRef.current) {
            throw new Error('Basic Pitch model not loaded');
        }

        setStatusMessage('Running AI pitch detection...');
        setAnalysisProgress(0);

        // Collect all frames
        const frames = [];
        const onsets = [];
        const contours = [];

        // Process audio through Basic Pitch
        await basicPitchRef.current.evaluateModel(
            audioData,
            (f, o, c) => {
                frames.push(...f);
                onsets.push(...o);
                contours.push(...c);
            },
            (progress) => {
                setAnalysisProgress(Math.round(progress * 100));
            }
        );

        // Convert to note events using the library functions
        const notesWithBends = addPitchBendsToNoteEvents(
            contours,
            outputToNotesPoly(frames, onsets, 0.25, 0.25, 5)
        );
        
        const notes = noteFramesToTime(notesWithBends);

        return notes;
    }, []);

    // Match chord from pitch classes
    const matchChordFromPitchClasses = useCallback((pitchClasses) => {
        if (!pitchClasses || pitchClasses.length < 2) return null;

        let bestMatch = null;
        let bestScore = -1;

        // Try each note as potential root
        for (const potentialRoot of pitchClasses) {
            const rootIndex = PITCH_CLASSES.indexOf(potentialRoot);
            if (rootIndex === -1) continue;

            // Calculate intervals from this root (as semitones)
            const intervals = pitchClasses.map(note => {
                const noteIndex = PITCH_CLASSES.indexOf(note);
                const interval = (noteIndex - rootIndex + 12) % 12;
                return interval;
            }).sort((a, b) => a - b);

            // Remove duplicates
            const uniqueIntervals = [...new Set(intervals)];
            
            // Convert semitones to interval names
            const intervalNames = uniqueIntervals.map(s => SEMITONE_TO_INTERVAL[s]);

            // Try to match against chord types
            for (const chordData of CHORD_TYPES) {
                const chordIntervalNames = chordData.intervals; // These are names like ["R", "3", "5"]
                
                // Convert chord interval names to semitones for comparison
                const chordIntervalSemitones = chordIntervalNames.map(name => {
                    const entry = Object.entries(SEMITONE_TO_INTERVAL).find(([, v]) => v === name);
                    return entry ? parseInt(entry[0]) : -1;
                }).filter(s => s >= 0);
                
                // Check how many of our intervals match the chord intervals
                const matchedIntervals = uniqueIntervals.filter(interval => 
                    chordIntervalSemitones.includes(interval)
                );
                
                // Check how many chord intervals we're missing
                const missingIntervals = chordIntervalSemitones.filter(interval =>
                    !uniqueIntervals.includes(interval)
                );
                
                // Score: matched / total chord intervals, penalize for extra notes
                const matchRatio = matchedIntervals.length / chordIntervalSemitones.length;
                const extraNotes = uniqueIntervals.length - matchedIntervals.length;
                const score = matchRatio - (extraNotes * 0.1) - (missingIntervals.length * 0.15);
                
                // Must have at least root (0) and one defining interval (3rd or 5th)
                const hasRoot = matchedIntervals.includes(0);
                const hasThird = matchedIntervals.includes(3) || matchedIntervals.includes(4);
                
                if (hasRoot && hasThird && score > bestScore) {
                    bestScore = score;
                    bestMatch = {
                        name: `${potentialRoot}${chordData.name === 'Major' ? '' : chordData.abbreviation}`,
                        root: potentialRoot,
                        intervals: chordIntervalSemitones,
                        intervalsUsed: chordIntervalNames, // Interval names like ["R", "3", "5"]
                        chordType: chordData, // The full chord type object with voicings!
                        detectedIntervals: uniqueIntervals,
                        notes: pitchClasses,
                        score: score
                    };
                }
            }
        }

        return bestMatch;
    }, [SEMITONE_TO_INTERVAL]);

    // Process detected notes
    const processDetectedNotes = useCallback((notes) => {
        try {
            // Filter by confidence and extract unique pitch classes
            const confidentNotes = notes.filter(n => n.amplitude >= confidenceThreshold);
            
            setRawDetectedNotes(confidentNotes.map(n => ({
                midi: n.pitchMidi,
                name: midiToPitchClass(n.pitchMidi),
                confidence: n.amplitude,
                startTime: n.startTimeSeconds,
                duration: n.durationSeconds
            })));

            // Get unique pitch classes
            const pitchClassSet = new Set();
            confidentNotes.forEach(n => {
                pitchClassSet.add(midiToPitchClass(n.pitchMidi));
            });
            
            const activePitchClasses = Array.from(pitchClassSet);
            setDetectedNotes(activePitchClasses);
            
            if (activePitchClasses.length < 2) {
                setStatusMessage(`Only ${activePitchClasses.length} note(s) detected. Try playing louder or adjusting confidence.`);
                setIsAnalyzing(false);
                return;
            }
            
            // Match chord
            const chordResult = matchChordFromPitchClasses(activePitchClasses);
            
            if (chordResult) {
                setDetectedChord(chordResult);
                setStatusMessage(`Detected: ${chordResult.name}`);
                
                // Generate voicings using the correct parameters:
                // rootNote, intervalsUsed (names), FRETBOARD_NOTES, chordType object
                try {
                    const generatedVoicings = generateAllVoicings(
                        chordResult.root,
                        chordResult.intervalsUsed,  // Interval names like ["R", "3", "5"]
                        FRETBOARD_NOTES,            // The fretboard notes array
                        chordResult.chordType       // The chord type object with voicings
                    );
                    setVoicings(generatedVoicings || []);
                    setVoicingIndex(0);
                    
                    if (generatedVoicings && generatedVoicings.length > 0) {
                        setStatusMessage(`Detected: ${chordResult.name} (${generatedVoicings.length} voicings)`);
                    } else {
                        setStatusMessage(`Detected: ${chordResult.name} (no predefined voicings available)`);
                    }
                } catch (e) {
                    console.error('Voicing generation error:', e);
                    setVoicings([]);
                }
            } else {
                setStatusMessage(`Notes: ${activePitchClasses.join(', ')} - No matching chord found`);
                setDetectedChord(null);
                setVoicings([]);
            }
            
            setIsAnalyzing(false);
            
        } catch (error) {
            console.error('Processing error:', error);
            setStatusMessage(`Processing error: ${error.message}`);
            setIsAnalyzing(false);
        }
    }, [confidenceThreshold, matchChordFromPitchClasses]);

    // Record and analyze
    const recordAndAnalyze = useCallback(async () => {
        if (!modelLoaded) {
            setStatusMessage('Please wait for the AI model to load...');
            return;
        }

        try {
            setIsRecording(true);
            setRecordingProgress(0);
            setStatusMessage('Recording... Strum your chord now!');
            setDetectedChord(null);
            setDetectedNotes([]);
            setRawDetectedNotes([]);
            setVoicings([]);

            // Record audio
            const audioData = await recordAudio();
            recordedBufferRef.current = audioData;

            setIsRecording(false);
            setIsAnalyzing(true);
            setStatusMessage('Running AI pitch detection...');

            // Analyze with Basic Pitch
            const notes = await analyzeWithBasicPitch(audioData);
            
            processDetectedNotes(notes);

        } catch (error) {
            console.error('Recording/Analysis error:', error);
            setStatusMessage(`Error: ${error.message}`);
            setIsRecording(false);
            setIsAnalyzing(false);
        }
    }, [modelLoaded, recordAudio, analyzeWithBasicPitch, processDetectedNotes]);

    // Re-analyze with new threshold
    const reAnalyze = useCallback(async () => {
        if (recordedBufferRef.current && modelLoaded) {
            setIsAnalyzing(true);
            setStatusMessage('Re-analyzing with new threshold...');
            
            try {
                const notes = await analyzeWithBasicPitch(recordedBufferRef.current);
                processDetectedNotes(notes);
            } catch (error) {
                console.error('Re-analysis error:', error);
                setStatusMessage(`Error: ${error.message}`);
                setIsAnalyzing(false);
            }
        }
    }, [modelLoaded, analyzeWithBasicPitch, processDetectedNotes]);

    // Voicing navigation
    const nextVoicing = () => {
        if (voicings.length > 0) {
            setVoicingIndex((prev) => (prev + 1) % voicings.length);
        }
    };

    const prevVoicing = () => {
        if (voicings.length > 0) {
            setVoicingIndex((prev) => (prev - 1 + voicings.length) % voicings.length);
        }
    };

    // Get fret classes for visualization
    const getFretClass = (stringIndex, fretIndex, note) => {
        const classes = ['fret'];
        const normalizedNote = normalizeNote(note);

        // Highlight detected notes
        if (detectedNotes.includes(normalizedNote)) {
            classes.push('detected-note');
        }

        // Highlight suggested voicing
        if (voicings.length > 0 && voicings[voicingIndex]) {
            const currentVoicing = voicings[voicingIndex];
            if (currentVoicing.notes && Array.isArray(currentVoicing.notes)) {
                const isInVoicing = currentVoicing.notes.some(
                    v => v.stringIndex === stringIndex && v.fretIndex === fretIndex
                );
                if (isInVoicing) {
                    classes.push('suggested-note');
                }
            }
        }

        return classes.join(' ');
    };

    return (
        <div className="audio-chord-detector">
            <div className="detector-header">
                <h1>🎤 Audio Chord Detector</h1>
                <div className="header-badge">
                    <span className="ai-badge">Powered by Spotify Basic Pitch AI</span>
                </div>
            </div>

            <div className="main-content">
                <div className="control-section">
                    {/* Model Loading Indicator */}
                    {isModelLoading && (
                        <div className="model-loading">
                            <div className="loading-spinner"></div>
                            <span>Loading AI model (first time only)...</span>
                        </div>
                    )}

                    <div className="record-controls">
                        <button 
                            className={`record-btn ${isRecording ? 'recording' : ''} ${isAnalyzing ? 'analyzing' : ''}`}
                            onClick={recordAndAnalyze}
                            disabled={isRecording || isAnalyzing || !modelLoaded}
                        >
                            {isRecording ? '● Recording...' : isAnalyzing ? '⏳ Analyzing...' : '● Record Chord'}
                        </button>
                        
                        {recordedBufferRef.current && !isRecording && !isAnalyzing && modelLoaded && (
                            <button className="reanalyze-btn" onClick={reAnalyze}>
                                Re-analyze
                            </button>
                        )}
                    </div>

                    {isRecording && (
                        <div className="progress-bar">
                            <div 
                                className="progress-fill" 
                                style={{ width: `${recordingProgress}%` }}
                            />
                        </div>
                    )}

                    {isAnalyzing && (
                        <div className="progress-bar analyzing">
                            <div 
                                className="progress-fill" 
                                style={{ width: `${analysisProgress}%` }}
                            />
                        </div>
                    )}

                    <div className="status-message">{statusMessage}</div>

                    <div className="settings-row">
                        <div className="setting">
                            <label>Duration: {recordDuration}s</label>
                            <input 
                                type="range" 
                                min="1" 
                                max="4" 
                                step="0.5"
                                value={recordDuration}
                                onChange={(e) => setRecordDuration(parseFloat(e.target.value))}
                                disabled={isRecording || isAnalyzing}
                            />
                        </div>
                        <div className="setting">
                            <label>Confidence: {(confidenceThreshold * 100).toFixed(0)}%</label>
                            <input 
                                type="range" 
                                min="0.2" 
                                max="0.9" 
                                step="0.05"
                                value={confidenceThreshold}
                                onChange={(e) => setConfidenceThreshold(parseFloat(e.target.value))}
                            />
                        </div>
                    </div>
                </div>

                {/* Raw Detected Notes (from AI) */}
                {rawDetectedNotes.length > 0 && (
                    <div className="raw-notes-section">
                        <h3>AI Detected Notes</h3>
                        <div className="raw-notes-list">
                            {rawDetectedNotes.map((note, i) => (
                                <div key={i} className="raw-note-item">
                                    <span className="note-name">{note.name}</span>
                                    <span className="note-midi">MIDI {note.midi}</span>
                                    <span className="note-confidence">{(note.confidence * 100).toFixed(0)}%</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Detected Pitch Classes */}
                {detectedNotes.length > 0 && (
                    <div className="detected-section">
                        <h3>Unique Pitch Classes</h3>
                        <div className="detected-notes">
                            {detectedNotes.map((note, i) => (
                                <span key={i} className="note-badge">{note}</span>
                            ))}
                        </div>
                    </div>
                )}

                {/* Chord Result */}
                {detectedChord && (
                    <div className="chord-section">
                        <div className="chord-name">{detectedChord.name}</div>
                        <div className="chord-details">
                            <span>Root: {detectedChord.root}</span>
                            <span>Intervals: {detectedChord.detectedIntervals.join(', ')}</span>
                        </div>
                    </div>
                )}

                {/* Voicing Navigation */}
                {voicings.length > 0 && (
                    <div className="voicing-section">
                        <div className="voicing-nav">
                            <button onClick={prevVoicing}>◀ Previous</button>
                            <span className="voicing-counter">
                                {voicingIndex + 1} / {voicings.length}
                            </span>
                            <button onClick={nextVoicing}>Next ▶</button>
                        </div>
                    </div>
                )}

                {/* Fretboard */}
                <div className="fretboard-section">
                    <h3>Fretboard</h3>
                    <div className="fretboard">
                        {FRETBOARD_NOTES.map((string, stringIndex) => (
                            <div className="string" key={stringIndex}>
                                {string.slice(0, 13).map((note, fretIndex) => (
                                    <div 
                                        key={fretIndex}
                                        className={getFretClass(stringIndex, fretIndex, note)}
                                    >
                                        <span className="note-label">{note}</span>
                                    </div>
                                ))}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AudioChordDetectorMode;

