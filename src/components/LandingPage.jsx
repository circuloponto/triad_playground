import { useAuth } from '../contexts/AuthContext';
import { Guitar, RefreshCw, Music, MapPin } from 'lucide-react';
import './LandingPage.css';

export default function LandingPage() {
  const { login } = useAuth();

  const features = [
    { icon: Guitar, title: 'Fretboard Visualization', description: 'See chord positions across the entire fretboard with intuitive color-coded guides' },
    { icon: RefreshCw, title: 'Cycle-Based Learning', description: 'Practice through cycles of 2nds, 3rds, 4ths, 5ths, 6ths, and 7ths' },
    { icon: Music, title: 'Custom Progressions', description: 'Enter any chord progression and find optimal voice-leading paths' },
    { icon: MapPin, title: 'Multiple Approaches', description: 'Linear, neck area, and suggestion modes for different learning styles' },
  ];

  return (
    <div className="landing-page">
      <div className="landing-hero">
        <div className="landing-logo">
          <svg width="80" height="80" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="2" y="2" width="28" height="28" rx="6" stroke="#9C9389" strokeWidth="2" fill="none"/>
            <circle cx="16" cy="16" r="8" stroke="#B8976C" strokeWidth="2" fill="none"/>
            <circle cx="16" cy="16" r="3" fill="#B8976C"/>
          </svg>
        </div>
        <h1 className="landing-title">matema</h1>
        <p className="landing-subtitle">
          Master chord progressions with Mick Goodrick's cycle-based voice leading system
        </p>
      </div>

      <div className="landing-features">
        {features.map((feature, index) => {
          const IconComponent = feature.icon;
          return (
            <div className="feature-card" key={index}>
              <div className="feature-icon">
                <IconComponent size={28} strokeWidth={1.5} />
              </div>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </div>
          );
        })}
      </div>

      <div className="landing-cta">
        <button className="cta-button" onClick={login}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
          </svg>
          Get Started with Google
        </button>
        <p className="cta-subtext">Free to use. No credit card required.</p>
      </div>

      <footer className="landing-footer">
        <p>Built for guitarists who want to master voice leading</p>
      </footer>
    </div>
  );
}

