import './Controls.css';

export default function Controls({
  config,
  setConfig,
  cycle,
  setCycle,
  availableCycles,
  direction,
  setDirection,
  onNext,
  onPrevious,
  onReset,
  canGoNext,
  canGoPrevious,
  activeMode
}) {
  const isProgressionMode = activeMode === 'progression';
  const isChordBibleMode = activeMode === 'chordBible';
  const rootNotes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const scales = [
    { value: 'major', label: 'Major' },
    { value: 'minor', label: 'Minor' },
    { value: 'melodicMinor', label: 'Melodic Minor' },
    { value: 'harmonicMinor', label: 'Harmonic Minor' },
    { value: 'harmonicMajor', label: 'Harmonic Major' },
    { value: 'halfWhole', label: 'Half-Whole' },
    { value: 'wholeHalf', label: 'Whole-Half' }
  ];

  // Ensure config exists and has root
  const currentRoot = config?.root || 'C';
  const currentScale = config?.scaleType || 'major';

  const handleRootChange = (e) => {
    setConfig({ ...config, root: e.target.value });
  };

  const handleScaleChange = (e) => {
    setConfig({ ...config, scaleType: e.target.value });
  };

  const handleCycleChange = (e) => {
    const cycleNumber = parseInt(e.target.value);
    setCycle(cycleNumber);
  };

  const handleDirectionChange = (e) => {
    setDirection(e.target.value);
  };

  return (
    <div className="controls">
      {/* Hide cycle controls in progression and chord bible mode */}
      {!isProgressionMode && !isChordBibleMode && (
        <>
          <div className="control-group">
            <label htmlFor="root">Root Note:</label>
            <select id="root" value={currentRoot} onChange={handleRootChange}>
              {rootNotes.map(note => (
                <option key={note} value={note}>{note}</option>
              ))}
            </select>
          </div>

          <div className="control-group">
            <label htmlFor="scale">Scale:</label>
            <select id="scale" value={currentScale} onChange={handleScaleChange}>
              {scales.map(scale => (
                <option key={scale.value} value={scale.value}>{scale.label}</option>
              ))}
            </select>
          </div>

          <div className="control-group">
            <label htmlFor="cycle">Cycle:</label>
            <select id="cycle" value={cycle} onChange={handleCycleChange}>
              {availableCycles.map(cycleNum => (
                <option key={cycleNum} value={cycleNum}>Cycle {cycleNum}</option>
              ))}
            </select>
          </div>
        </>
      )}

      {!isChordBibleMode && (
        <div className="control-group">
          <label htmlFor="direction">Direction:</label>
          <select id="direction" value={direction} onChange={handleDirectionChange}>
            <option value="ascending">Ascending</option>
            <option value="descending">Descending</option>
          </select>
        </div>
      )}

      <div className="control-group navigation">
        <button onClick={onPrevious} disabled={!canGoPrevious}>
          Previous
        </button>
        <button onClick={onReset}>
          Reset
        </button>
        <button onClick={onNext} disabled={!canGoNext}>
          Next
        </button>
      </div>
    </div>
  );
}
