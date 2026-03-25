import { useState, useEffect, useRef, useCallback } from 'react';
import { getSampleInfo, getAllSampleKeys } from '../utils/noteToSample';

const ARPEGGIO_DELAY = 0.15;  // seconds between notes in an arpeggio
const TRIAD_GAP = 0.20;       // seconds of silence between triads in a sequence
const NOTE_DURATION = 1.5;    // max ring time per note
const REVERB_DURATION = 1.0;  // impulse response length in seconds
const REVERB_DECAY = 2.0;     // how fast the reverb tail decays
const REVERB_WET = 0.1;      // wet mix level (0 = dry, 1 = full reverb)

// Generate a synthetic impulse response for a simple room reverb
function createReverbIR(ctx, duration, decay) {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * duration;
  const ir = ctx.createBuffer(2, length, sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return ir;
}

export function useGuitarSound() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [currentPlayingIndex, setCurrentPlayingIndex] = useState(-1);

  const audioCtxRef = useRef(null);
  const reverbSendRef = useRef(null);
  const bufferMapRef = useRef(new Map());
  const activeSourcesRef = useRef([]);
  const playTimeoutRef = useRef(null);

  // Initialize AudioContext and preload samples
  useEffect(() => {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    audioCtxRef.current = ctx;

    // Set up reverb: convolver → wetGain → destination
    const convolver = ctx.createConvolver();
    convolver.buffer = createReverbIR(ctx, REVERB_DURATION, REVERB_DECAY);
    const wetGain = ctx.createGain();
    wetGain.gain.value = REVERB_WET;
    convolver.connect(wetGain);
    wetGain.connect(ctx.destination);
    reverbSendRef.current = convolver;

    const sampleKeys = getAllSampleKeys();
    const bufferMap = new Map();

    Promise.all(
      sampleKeys.map(key =>
        fetch(`/samples/${key}.mp3`)
          .then(res => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.arrayBuffer();
          })
          .then(arrayBuf => ctx.decodeAudioData(arrayBuf))
          .then(audioBuffer => bufferMap.set(key, audioBuffer))
          .catch(() => { /* silently skip failed samples */ })
      )
    ).then(() => {
      bufferMapRef.current = bufferMap;
      setIsLoaded(true);
    });

    return () => {
      ctx.close();
    };
  }, []);

  const stopAll = useCallback(() => {
    activeSourcesRef.current.forEach(source => {
      try { source.stop(); } catch (_) { /* already stopped */ }
    });
    activeSourcesRef.current = [];
    if (playTimeoutRef.current) {
      clearTimeout(playTimeoutRef.current);
      playTimeoutRef.current = null;
    }
    setIsPlaying(false);
    setCurrentPlayingIndex(-1);
  }, []);

  // Play a single note at a given string and fret
  const playNote = useCallback((stringIndex, fret) => {
    const ctx = audioCtxRef.current;
    if (!ctx || !isLoaded) return;
    ctx.resume();

    const info = getSampleInfo(stringIndex, fret);
    if (!info) return;

    const buffer = bufferMapRef.current.get(info.sampleKey);
    if (!buffer) return;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = info.playbackRate;

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.7, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + NOTE_DURATION);

    source.connect(gain);
    gain.connect(ctx.destination);
    if (reverbSendRef.current) gain.connect(reverbSendRef.current);
    source.start(now);
    source.stop(now + NOTE_DURATION);
  }, [isLoaded]);

  // Arpeggiate a single triad (positions sorted bass-first: highest string index first)
  const playTriad = useCallback((positions) => {
    const ctx = audioCtxRef.current;
    if (!ctx || !isLoaded || !positions || positions.length === 0) return;
    stopAll();
    ctx.resume();

    const now = ctx.currentTime;
    const sources = [];

    // Sort bass to treble (highest string index = lowest pitch first)
    const sorted = [...positions].sort((a, b) => b.string - a.string);

    sorted.forEach((pos, i) => {
      const info = getSampleInfo(pos.string, pos.fret);
      if (!info) return;
      const buffer = bufferMapRef.current.get(info.sampleKey);
      if (!buffer) return;

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = info.playbackRate;

      const gain = ctx.createGain();
      const startTime = now + i * ARPEGGIO_DELAY;
      gain.gain.setValueAtTime(0.7, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + NOTE_DURATION);

      source.connect(gain);
      gain.connect(ctx.destination);
      if (reverbSendRef.current) gain.connect(reverbSendRef.current);
      source.start(startTime);
      source.stop(startTime + NOTE_DURATION);
      sources.push(source);
    });

    activeSourcesRef.current = sources;
    if (sources.length > 0) {
      setIsPlaying(true);
      const lastNoteStart = (sorted.length - 1) * ARPEGGIO_DELAY;
      playTimeoutRef.current = setTimeout(
        () => setIsPlaying(false),
        (lastNoteStart + NOTE_DURATION) * 1000
      );
    }
  }, [isLoaded, stopAll]);

  // Play all triads in sequence as looping arpeggios (loops until stopAll)
  const playSequence = useCallback((positionHistory) => {
    const ctx = audioCtxRef.current;
    if (!ctx || !isLoaded || !positionHistory || positionHistory.length === 0) return;
    stopAll();
    ctx.resume();

    setIsPlaying(true);

    const scheduleTriad = (index) => {
      const ctx = audioCtxRef.current;
      if (!ctx) return;

      const entry = positionHistory[index];
      const now = ctx.currentTime;
      const sources = [];
      const sorted = [...entry.positions].sort((a, b) => b.string - a.string);

      sorted.forEach((pos, noteIndex) => {
        const info = getSampleInfo(pos.string, pos.fret);
        if (!info) return;
        const buffer = bufferMapRef.current.get(info.sampleKey);
        if (!buffer) return;

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = info.playbackRate;

        const gain = ctx.createGain();
        const noteStart = now + noteIndex * ARPEGGIO_DELAY;
        const fadeEnd = noteStart + NOTE_DURATION;

        gain.gain.setValueAtTime(0.7, noteStart);
        gain.gain.exponentialRampToValueAtTime(0.001, fadeEnd);

        source.connect(gain);
        gain.connect(ctx.destination);
        if (reverbSendRef.current) gain.connect(reverbSendRef.current);
        source.start(noteStart);
        source.stop(fadeEnd);
        sources.push(source);
      });

      activeSourcesRef.current = sources;
      setCurrentPlayingIndex(index);

      // Compute arpeggio duration based on actual note count
      const arpeggioTime = sorted.length * ARPEGGIO_DELAY;
      const totalChordTime = arpeggioTime + TRIAD_GAP;

      // Schedule next triad, looping back to 0
      const nextIndex = (index + 1) % positionHistory.length;
      playTimeoutRef.current = setTimeout(() => {
        scheduleTriad(nextIndex);
      }, totalChordTime * 1000);
    };

    scheduleTriad(0);
  }, [isLoaded, stopAll]);

  // Play beats with all notes simultaneous (for counterpoint / polyphony)
  const playPolyphonic = useCallback((beatGroups, beatDuration = 0.7) => {
    const ctx = audioCtxRef.current;
    if (!ctx || !isLoaded || !beatGroups || beatGroups.length === 0) return;
    stopAll();
    ctx.resume();

    setIsPlaying(true);

    const scheduleBeat = (index) => {
      const ctx = audioCtxRef.current;
      if (!ctx) return;

      const group = beatGroups[index];
      const now = ctx.currentTime;
      const sources = [];

      for (const pos of group.positions) {
        const info = getSampleInfo(pos.string, pos.fret);
        if (!info) continue;
        const buffer = bufferMapRef.current.get(info.sampleKey);
        if (!buffer) continue;

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = info.playbackRate;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.6, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + NOTE_DURATION);

        source.connect(gain);
        gain.connect(ctx.destination);
        if (reverbSendRef.current) gain.connect(reverbSendRef.current);
        source.start(now);        // all notes start at the same time
        source.stop(now + NOTE_DURATION);
        sources.push(source);
      }

      activeSourcesRef.current = sources;
      setCurrentPlayingIndex(index);

      if (index < beatGroups.length - 1) {
        playTimeoutRef.current = setTimeout(() => {
          scheduleBeat(index + 1);
        }, beatDuration * 1000);
      } else {
        // Stop after last beat
        playTimeoutRef.current = setTimeout(() => {
          setIsPlaying(false);
          setCurrentPlayingIndex(-1);
        }, beatDuration * 1000);
      }
    };

    scheduleBeat(0);
  }, [isLoaded, stopAll]);

  // Cleanup on unmount
  useEffect(() => {
    return () => stopAll();
  }, [stopAll]);

  return { playNote, playTriad, playSequence, playPolyphonic, stopAll, isPlaying, isLoaded, currentPlayingIndex };
}
