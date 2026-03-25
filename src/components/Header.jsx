import './Header.css';

export default function Header({ userMenu }) {
  return (
    <header className="header">
      <div className="logo-container">
        <div className="logo-icon">
          <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
            {/* Fretboard-inspired cardinal sign */}
            {/* North */}
            <line x1="20" y1="5" x2="20" y2="15" stroke="#9C9389" strokeWidth="2" strokeLinecap="round"/>
            <polygon points="20,5 16,12 24,12" fill="#9C9389"/>
            {/* East */}
            <line x1="25" y1="20" x2="35" y2="20" stroke="#B8976C" strokeWidth="2" strokeLinecap="round"/>
            <polygon points="35,20 28,16 28,24" fill="#B8976C"/>
            {/* South */}
            <line x1="20" y1="25" x2="20" y2="35" stroke="#9C9389" strokeWidth="2" strokeLinecap="round"/>
            <polygon points="20,35 16,28 24,28" fill="#9C9389"/>
            {/* West */}
            <line x1="15" y1="20" x2="5" y2="20" stroke="#B8976C" strokeWidth="2" strokeLinecap="round"/>
            <polygon points="5,20 12,16 12,24" fill="#B8976C"/>
            {/* Center circle */}
            <circle cx="20" cy="20" r="3" fill="#262220"/>
          </svg>
        </div>
        <span className="logo-text">matema</span>
      </div>

      <div className="user-profile">
        {userMenu}
      </div>
    </header>
  );
}

