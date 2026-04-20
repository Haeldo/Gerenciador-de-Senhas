import React, { useState } from 'react';
import { useStore } from './store/useStore';
import Setup from './components/Setup';
import Login from './components/Login';
import Dashboard from './components/Dashboard';

export default function App() {
  const { isAuthenticated } = useStore();
  const [view, setView] = useState<'login' | 'setup'>('login');

  if (!isAuthenticated) {
    if (view === 'setup') {
      return <Setup onBack={() => setView('login')} />;
    }
    return <Login onGoToSetup={() => setView('setup')} />;
  }

  return <Dashboard />;
}
