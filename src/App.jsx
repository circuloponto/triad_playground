import { useState } from 'react'
import './App.css'
import Controls from './components/Controls'
import Sidebar from './components/Sidebar'
import LandingPage from './components/LandingPage'
import {
  LinearMode,
  NeckAreaMode,
  SuggestionsMode,
  HoverMode,
  CarouselMode,
  ProgressionMode,
  ChordBibleMode,
  ScaleExplorerMode,
  IntervalTrainerMode,
  FretboardTrainerMode,
  AudioChordDetectorMode,
  CounterpointMode
} from './components/modes'
import { AuthProvider, useAuth } from './contexts/AuthContext'

function AppContent() {
  const { user, loading } = useAuth();
  const [activeMode, setActiveMode] = useState('linear');

  const [config, setConfig] = useState({
    root: 'C',
    scaleType: 'major',
    triadType: 'major'
  });

  const [cycle, setCycle] = useState(2);
  const [direction, setDirection] = useState('descending');
  const availableCycles = [2, 3, 4, 5, 6, 7];

  const [navigation, setNavigation] = useState({
    onNext: null,
    onPrevious: null,
    onReset: null,
    canGoNext: false,
    canGoPrevious: false
  });

  const handleNext = () => {
    if (navigation.onNext) {
      navigation.onNext();
    }
  };

  const handlePrevious = () => {
    if (navigation.onPrevious) {
      navigation.onPrevious();
    }
  };

  const handleReset = () => {
    if (navigation.onReset) {
      navigation.onReset();
    }
  };

  // Show loading state
  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
      </div>
    );
  }

  // Show landing page for non-authenticated users
  if (!user) {
    return <LandingPage />;
  }

  // Render the appropriate mode component
  const renderModeComponent = () => {
    const commonProps = {
      config,
      cycle,
      direction,
      onPositionChange: setNavigation
    };

    switch (activeMode) {
      case 'linear':
        return <LinearMode {...commonProps} />;
      case 'neckArea':
        return <NeckAreaMode {...commonProps} />;
      case 'suggestions':
        return <SuggestionsMode {...commonProps} />;
      case 'hover':
        return <HoverMode {...commonProps} />;
      case 'carousel':
        return <CarouselMode {...commonProps} />;
      case 'progression':
        return <ProgressionMode {...commonProps} />;
      case 'chordBible':
        return <ChordBibleMode {...commonProps} />;
      case 'scaleExplorer':
        return <ScaleExplorerMode />;
      case 'intervalTrainer':
        return <IntervalTrainerMode />;
      case 'fretboardTrainer':
        return <FretboardTrainerMode />;
      case 'audioDetector':
        return <AudioChordDetectorMode />;
      case 'counterpoint':
        return <CounterpointMode />;
      default:
        return <LinearMode {...commonProps} />;
    }
  };

  // Show main app for authenticated users
  return (
    <div className="app-layout">
      <Sidebar activeMode={activeMode} onModeChange={setActiveMode} />
      <main className="app-main">
        {activeMode !== 'counterpoint' && (
          <Controls
            config={config}
            setConfig={setConfig}
            cycle={cycle}
            setCycle={setCycle}
            availableCycles={availableCycles}
            direction={direction}
            setDirection={setDirection}
            onNext={handleNext}
            onPrevious={handlePrevious}
            onReset={handleReset}
            canGoNext={navigation.canGoNext}
            canGoPrevious={navigation.canGoPrevious}
            activeMode={activeMode}
          />
        )}
        {renderModeComponent()}
      </main>
    </div>
  )
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App
