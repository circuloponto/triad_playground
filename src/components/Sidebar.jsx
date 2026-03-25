import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { TrendingUp, Square, Lightbulb, MousePointer, GalleryHorizontal, Music, LogOut, BookOpen, Layers, Grid3X3, Guitar, Mic, AudioLines } from 'lucide-react';
import './Sidebar.css';

export default function Sidebar({ activeMode, onModeChange }) {
  const { user, logout } = useAuth();
  const [expanded, setExpanded] = useState(false);

  const modes = [
    { id: 'linear', name: 'Linear', icon: TrendingUp, description: 'Ascending/descending through string sets' },
    { id: 'neckArea', name: 'Neck Area', icon: Square, description: 'Constrain progression to a region' },
    { id: 'suggestions', name: 'Suggestions', icon: Lightbulb, description: 'Choose from multiple paths' },
    { id: 'hover', name: 'Hover', icon: MousePointer, description: 'Hover to preview, click to select' },
    { id: 'carousel', name: 'Carousel', icon: GalleryHorizontal, description: 'Browse one option at a time' },
    { id: 'progression', name: 'Progression', icon: Music, description: 'Practice custom chord progressions' },
    { id: 'chordBible', name: 'Chord Bible', icon: BookOpen, description: 'Library of chords and voicings' },
    { id: 'scaleExplorer', name: 'Scale Explorer', icon: Layers, description: 'Explore scales and their chords' },
    { id: 'intervalTrainer', name: 'Interval Puzzle', icon: Grid3X3, description: 'Train your interval knowledge' },
    { id: 'fretboardTrainer', name: 'Fretboard Trainer', icon: Guitar, description: 'Learn the fretboard positions' },
    { id: 'audioDetector', name: 'Audio Detector', icon: Mic, description: 'Detect chords from audio' },
    { id: 'counterpoint', name: 'Counterpoint', icon: AudioLines, description: 'Practice species counterpoint' },
  ];

  return (
    <aside
      className={`sidebar ${expanded ? 'expanded' : ''}`}
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
    >
      {/* Logo */}
      <div className="sidebar-logo">
        <div className="logo-icon">
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
            <rect x="2" y="2" width="28" height="28" rx="6" stroke="#9C9389" strokeWidth="2" fill="none" />
            <circle cx="16" cy="16" r="8" stroke="#B8976C" strokeWidth="2" fill="none" />
            <circle cx="16" cy="16" r="3" fill="#B8976C" />
          </svg>
        </div>
        <span className="logo-text">matema</span>
      </div>

      {/* Navigation */}
      <nav className="sidebar-nav">
        <div className="nav-section">
          <span className="nav-section-title">Modes</span>
          {modes.map(mode => {
            const IconComponent = mode.icon;
            return (
              <button
                key={mode.id}
                className={`nav-item ${activeMode === mode.id ? 'active' : ''}`}
                onClick={() => onModeChange(mode.id)}
              >
                <span className="nav-icon">
                  <IconComponent size={20} strokeWidth={1.5} />
                </span>
                <div className="nav-content">
                  <span className="nav-name">{mode.name}</span>
                  <span className="nav-description">{mode.description}</span>
                </div>
              </button>
            );
          })}
        </div>
      </nav>

      {/* User section */}
      <div className="sidebar-footer">
        <div className="user-section">
          {user?.avatar ? (
            <img src={user.avatar} alt={user.name} className="user-avatar" />
          ) : (
            <div className="user-avatar-placeholder">
              {user?.name?.charAt(0).toUpperCase() || 'U'}
            </div>
          )}
          <div className="user-info">
            <span className="user-name">{user?.name || 'User'}</span>
            <span className="user-email">{user?.email || ''}</span>
          </div>
        </div>
        <button className="logout-button" onClick={logout}>
          <LogOut size={18} strokeWidth={1.5} />
          <span>Sign out</span>
        </button>
      </div>
    </aside>
  );
}
