import { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'react-toastify';
import api from "../utils/api";

// Helper function to get cookie value
const getCookie = (name) => {
  const value = `; ${document.cookie}`;
  const parts = value.split(`; ${name}=`);
  if (parts.length === 2) return parts.pop().split(';').shift();
  return null;
};

const HomePage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [formData, setFormData] = useState({
    from: '',
    to: '',
    date: '',
    time: '',
    seats: 1
  });

  const [rides, setRides] = useState([]);
  const [searching, setSearching] = useState(false);

  // Refs for Google Places inputs
  const fromInputRef = useRef(null);
  const toInputRef = useRef(null);

  // Check authentication status on component mount and page reload
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const accessToken = getCookie('accessToken');
        if (!accessToken) {
          // If we have a redirect message in location state, show it
          if (location.state?.message) {
            toast.info(location.state.message);
            // Clear the state to prevent showing the message again
            window.history.replaceState({}, '');
          }
          setIsLoading(false);
          return;
        }

        // Verify the token with the backend
        const response = await api.get('/api/auth/me');
        if (response.data) {
          setUser(response.data.user);
          // Store user data in localStorage
          localStorage.setItem('user', JSON.stringify(response.data.user));
        }
      } catch (error) {
        console.error('Auth check failed:', error);
        // Clear invalid tokens
        document.cookie = 'accessToken=; Path=/; Expires=Thu, 01 Jan 1970 00:00:01 GMT;';
        document.cookie = 'refreshToken=; Path=/; Expires=Thu, 01 Jan 1970 00:00:01 GMT;';
        localStorage.removeItem('user');

        // Show error message if this was a redirect from auth
        if (location.state?.message) {
          toast.error('Session expired. Please sign in again.');
          window.history.replaceState({}, '');
        }
      } finally {
        setIsLoading(false);
      }
    };

    checkAuth();
    // we intentionally only want this to run when location changes
  }, [location]);

  // If the user was redirected to here with a "from", navigate to it
  useEffect(() => {
    if (location.state?.from) {
      navigate(location.state.from, { replace: true });
    }
  }, [location.state, navigate]);

  // Submit handler
  // helper: ask backend if session is valid
const isLoggedIn = async () => {
  try {
    const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';
    const res = await fetch(`${baseUrl}/api/me`, {
      method: 'GET',
      credentials: 'include', // IMPORTANT for httpOnly cookies
      headers: { 'Accept': 'application/json' }
    });
    if (!res.ok) return false;
    // optional: parse JSON to check shape
    const data = await res.json().catch(() => null);
    // adjust the check depending on your API response (data.user, data.success, etc.)
    return !!(data && (data.user || data.success || res.status === 200));
  } catch (err) {
    console.warn('isLoggedIn error', err);
    return false;
  }
};

const handleSubmit = async (e) => {
  e.preventDefault();

  try {
    // 1) verify login state with backend (works even if token is httpOnly)
    const logged = await isLoggedIn();
    if (!logged) {
      // optional: send redirect info so user returns to search after login
      navigate('/auth', {
        state: {
          from: location.pathname,
          message: 'Please log in to search for rides'
        }
      });
      return;
    }

    // 2) now perform the search
    // Format date from DD/MM/YYYY to YYYY-MM-DD for the API
    let formattedDate = '';
    if (formData.date) {
      const [day, month, year] = formData.date.split('/');
      formattedDate = `${year}-${month}-${day}`;
    } else {
      toast.error('Please select a date');
      return;
    }

    const queryParams = new URLSearchParams({
      startPoint: formData.from,
      endPoint: formData.to,
      departureTime: `${formattedDate}T${formData.time}:00.000Z`,
      seats: formData.seats
    }).toString();

    setSearching(true);
    setRides([]);

    const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

    // If your backend relies on httpOnly cookies for auth, you DON'T need Authorization header.
    // But if you still use a visible accessToken cookie for Authorization, include it.
    const accessToken = getCookie('accessToken'); // may be null if httpOnly
    const headers = { 'Content-Type': 'application/json' };
    if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;

    const res = await fetch(`${baseUrl}/api/rides/search?${queryParams}`, {
      method: 'GET',
      headers,
      credentials: 'include' // include cookies (important for session auth)
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error((data && data.message) || 'Failed to search rides');
    }

    const ridesPayload = (data && (data.data || data.rides || data.results)) || [];
    setRides(Array.isArray(ridesPayload) ? ridesPayload : []);
    if (!ridesPayload || ridesPayload.length === 0) {
      toast.info('No rides found for the selected route/time.');
    } else {
      toast.success(`${ridesPayload.length} rides found`);
    }
    console.log('Available rides:', ridesPayload);
  } catch (err) {
    console.error('Error searching rides:', err);
    toast.error(err.message || 'Failed to search rides');
  } finally {
    setSearching(false);
  }
};

  // Google Maps Places Autocomplete setup
  useEffect(() => {
    const loadGoogleMapsScript = () => {
      // avoid adding duplicate script
      if (document.querySelector('script[src*="maps.googleapis.com"]')) {
        if (window.google) initAutocomplete();
        return;
      }

      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${import.meta.env.VITE_GOOGLE_MAPS_API_KEY}&libraries=places`;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);

      script.onload = () => {
        initAutocomplete();
      };
    };

    const initAutocomplete = () => {
      if (window.google && fromInputRef.current && toInputRef.current) {
        const fromAutocomplete = new window.google.maps.places.Autocomplete(fromInputRef.current, { types: ['geocode'] });
        fromAutocomplete.addListener('place_changed', () => {
          const place = fromAutocomplete.getPlace();
          handlePlaceChanged(place, 'from');
        });

        const toAutocomplete = new window.google.maps.places.Autocomplete(toInputRef.current, { types: ['geocode'] });
        toAutocomplete.addListener('place_changed', () => {
          const place = toAutocomplete.getPlace();
          handlePlaceChanged(place, 'to');
        });
      }
    };

    loadGoogleMapsScript();
    // empty deps -> run once
  }, []); // eslint-disable-line

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handlePlaceChanged = (place, name) => {
    // place.formatted_address may be undefined; fallback to name or empty string
    const address = place?.formatted_address || place?.name || '';
    setFormData(prev => ({
      ...prev,
      [name]: address
    }));
  };

  // For <input type="date"> value we need YYYY-MM-DD or empty string
  const dateInputValue = formData.date
    ? formData.date.split('/').reverse().join('-') // DD/MM/YYYY -> YYYY-MM-DD
    : '';

  // small helper to format ISO date-time nicely (if given)
  const formatDateTime = (iso) => {
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return iso;
      return d.toLocaleString();
    } catch {
      return iso;
    }
  };

  return (
    <div className="home-page">
      <div className="search-section">
        <div className="container">
          <form onSubmit={handleSubmit} className="search-form">
            <div className="form-grid">
              <div className="form-group">
                <label>From</label>
                <input
                  ref={fromInputRef}
                  type="text"
                  name="from"
                  value={formData.from}
                  onChange={handleChange}
                  className="form-input"
                  placeholder="Enter location"
                  required
                />
              </div>

              <div className="form-group">
                <label>To</label>
                <input
                  ref={toInputRef}
                  type="text"
                  name="to"
                  value={formData.to}
                  onChange={handleChange}
                  className="form-input"
                  placeholder="Enter destination"
                  required
                />
              </div>

              <div className="form-group date-group">
                <label>Date (DD/MM/YYYY)</label>
                <div className="input-with-picker">
                  <input
                    type="date"
                    name="date"
                    value={dateInputValue}
                    onChange={(e) => {
                      if (e.target.value) {
                        const [year, month, day] = e.target.value.split('-');
                        setFormData(prev => ({
                          ...prev,
                          date: `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`
                        }));
                      } else {
                        setFormData(prev => ({ ...prev, date: '' }));
                      }
                    }}
                    className="form-input"
                    required
                  />
                </div>
              </div>

              <div className="form-group time-group">
                <label>Time (HH:MM)</label>
                <div className="input-with-picker">
                  <input
                    type="time"
                    name="time"
                    value={formData.time}
                    onChange={handleChange}
                    className="form-input"
                    required
                  />
                </div>
              </div>

              <div className="form-group seats-group">
                <label>Seats</label>
                <select
                  name="seats"
                  value={formData.seats}
                  onChange={handleChange}
                  className="form-input"
                >
                  {[1, 2, 3, 4].map(num => (
                    <option key={num} value={num}>{num}</option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                className="search-button"
                disabled={searching}
              >
                {searching ? 'Searching...' : 'Find Rides'}
              </button>
            </div>
          </form>
        </div>
      </div>

      <div className="container available-rides mt-6">
        <h2>Available Rides</h2>

        {searching && (
          <div className="p-4">Searching for rides...</div>
        )}

        {!searching && rides.length === 0 && (
          <div className="p-4 text-gray-600">No rides found. Try different route or time.</div>
        )}

        <div className="grid gap-4 mt-4">
          {rides.map((ride, idx) => {
            // adapt these fields to match your API's ride object
            const id = ride.id || ride._id || idx;
            const driver = ride.driverName || ride.driver?.name || ride.user?.name || ride.driver || 'Driver';
            const start = ride.startPoint || ride.from || ride.origin || ride.pickup || formData.from;
            const end = ride.endPoint || ride.to || ride.destination || ride.dropoff || formData.to;
            const departure = ride.departureTime || ride.time || ride.startAt || ride.departure || '';
            const seatsAvailable = ride.seatsAvailable || ride.availableSeats || ride.seats || ride.capacity || 'N/A';
            const price = ride.price || ride.fare || ride.pricePerSeat || '—';

            return (
              <div key={id} className="ride-card p-4 border rounded shadow-sm">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="text-lg font-semibold">{driver}</div>
                    <div className="text-sm text-gray-600">{start} → {end}</div>
                    <div className="text-sm text-gray-600">Departure: {departure ? formatDateTime(departure) : '—'}</div>
                    <div className="text-sm text-gray-600">Seats available: {seatsAvailable}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-bold">₹{price}</div>
                    <button
                      className="mt-2 bg-green-600 text-white px-3 py-1 rounded"
                      onClick={() => {
                        // action: go to ride details / booking
                        navigate(`/rides/${id}`, { state: { ride } });
                      }}
                    >
                      View
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default HomePage;
