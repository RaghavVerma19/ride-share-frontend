// src/App.jsx
import { Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import Navbar from './components/NavBar';
import HomePage from './pages/HomePage';
import AuthPage from './pages/AuthPage.jsx';
import './styles/global.css';

function App() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const checkAuth = () => {
      // For development, you can comment out the redirect to test without auth
      // In production, you'll want to uncomment this
      /*
      const token = document.cookie
        .split('; ')
        .find(row => row.startsWith('accessToken='))
        ?.split('=')[1];

      if (!token && !['/auth', '/register'].includes(location.pathname)) {
        navigate('/auth', { 
          state: { from: location },
          replace: true
        });
      }
      */
    };

    checkAuth();
  }, [location, navigate]);

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="container mx-auto px-4 py-8">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/auth" element={<AuthPage />} />
          {/* Add other routes here */}
        </Routes>
      </main>
    </div>
  );
}

export default App;