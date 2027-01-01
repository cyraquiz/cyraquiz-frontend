import { createContext, useContext, useState, useCallback, useMemo } from 'react';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login');

  const openLogin = useCallback(() => {
    setAuthMode('login');
    setIsAuthModalOpen(true);
  }, []);

  const openRegister = useCallback(() => {
    setAuthMode('register');
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => setIsAuthModalOpen(false), []);
  const switchToLogin = useCallback(() => setAuthMode('login'), []);
  const switchToRegister = useCallback(() => setAuthMode('register'), []);
  const switchToForgot = useCallback(() => setAuthMode('forgot'), []);

  const login = useCallback((token, email) => {
    sessionStorage.setItem("token", token);
    sessionStorage.setItem("userEmail", email);
  }, []);

  const logout = useCallback(() => {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("userEmail");
  }, []);

  const getUser = useCallback(() => ({
    token: sessionStorage.getItem("token"),
    email: sessionStorage.getItem("userEmail"),
  }), []);

  const isLoggedIn = useCallback(() => !!sessionStorage.getItem("token"), []);

  const value = useMemo(() => ({
    isAuthModalOpen,
    authMode,
    openLogin,
    openRegister,
    closeAuthModal,
    switchToLogin,
    switchToRegister,
    switchToForgot,
    login,
    logout,
    getUser,
    isLoggedIn,
  }), [
    isAuthModalOpen,
    authMode,
    openLogin,
    openRegister,
    closeAuthModal,
    switchToLogin,
    switchToRegister,
    switchToForgot,
    login,
    logout,
    getUser,
    isLoggedIn,
  ]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
