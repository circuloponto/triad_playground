import { createContext, useContext, useState, useEffect } from 'react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // DEV MODE: Set to true to skip auth during development
  const DEV_MODE = true;
  const MOCK_USER = DEV_MODE ? { name: 'Dev User', email: 'dev@test.com' } : null;

  const [user, setUser] = useState(MOCK_USER);
  const [loading, setLoading] = useState(!DEV_MODE);

  // Fetch current user on mount
  useEffect(() => {
    if (!DEV_MODE) {
      fetchUser();
    }
  }, []);

  const fetchUser = async () => {
    try {
      const response = await fetch(`${API_URL}/auth/me`, {
        credentials: 'include'
      });
      const data = await response.json();

      if (data.user) {
        setUser(data.user);
      } else {
        setUser(null);
      }
    } catch (error) {
      console.error('Failed to fetch user:', error);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const login = () => {
    // Redirect to Google OAuth
    window.location.href = `${API_URL}/auth/google`;
  };

  const logout = async () => {
    try {
      await fetch(`${API_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include'
      });
      setUser(null);
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };

  // All features are available (no subscription gating for now)
  const hasFeature = () => true;

  const value = {
    user,
    loading,
    login,
    logout,
    hasFeature,
    refreshUser: fetchUser
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

