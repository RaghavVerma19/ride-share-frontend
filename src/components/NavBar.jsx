import { Link } from 'react-router-dom';
import { useEffect, useState, useRef } from 'react';

// small helper to read cookies
const getCookie = (name) => {
  const value = `; ${document.cookie}`;
  const parts = value.split(`; ${name}=`);
  if (parts.length === 2) return parts.pop().split(';').shift();
  return null;
};

const Navbar = () => {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef(null);

  // function to verify session with backend
  const verifySession = async (signal) => {
    try {
      // change this to your env var in production
      const url = 'http://localhost:3000/api/me';
      const accessToken = getCookie('accessToken');

      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          // if your backend expects a bearer token; otherwise remove this header
          ...(accessToken ? { 'Authorization': `Bearer ${accessToken}` } : {})
        },
        credentials: 'include', // send cookies if session-based
        signal
      });

      if (!res.ok) {
        // not authorized or other server error -> treat as not logged in
        setIsLoggedIn(false);
        return;
      }

      // if API returns JSON with user info you can parse it (not required)
      // const data = await res.json();
      setIsLoggedIn(true);
      // hide dropdown in case it was open before confirming login
      setShowDropdown(false);
    } catch (err) {
      if (err.name === 'AbortError') return; // fetch aborted on unmount
      // network error or other -> treat as not logged in
      setIsLoggedIn(false);
    }
  };

  // run on mount and when tab visibility changes
  useEffect(() => {
    const controller = new AbortController();
    verifySession(controller.signal);

    const handleVisibility = () => {
      // create a new controller for each check so it can be aborted if needed
      const c = new AbortController();
      verifySession(c.signal);
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      controller.abort();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // click-outside to close dropdown — only while the dropdown is open
  useEffect(() => {
    if (!showDropdown) return;

    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showDropdown]);

  const toggleDropdown = () => setShowDropdown(prev => !prev);

  return (
    <nav className="navbar">
      <div className="nav-container">
        <Link to="/" className="nav-logo">RideShare</Link>
        <div className="nav-actions">
          {isLoggedIn ? (
            <Link to="/profile" className="profile-icon-link">
              <span className="profile-icon">👤</span>
            </Link>
          ) : (
            <div className="auth-dropdown" ref={dropdownRef}>
              <button
                className="auth-button"
                onClick={toggleDropdown}
                aria-expanded={showDropdown}
                aria-haspopup="true"
              >
                <span>👤</span>
                <span className="auth-arrow">▼</span>
              </button>

              {showDropdown && (
                <div className="dropdown-menu">
                  <Link to="/auth?tab=login" className="dropdown-item" onClick={() => setShowDropdown(false)}>Login</Link>
                  <Link to="/auth?tab=signup" className="dropdown-item" onClick={() => setShowDropdown(false)}>Sign Up</Link>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
