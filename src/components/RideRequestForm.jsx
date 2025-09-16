import { useEffect, useRef, useState } from 'react';

const RideRequestForm = ({ onSubmit }) => {
  const [formData, setFormData] = useState({
    from: '',
    to: '',
    departure: '', // ISO-ish local string from datetime-local input (e.g. "2025-09-16T13:30")
    seats: 1,
    price: '',
    message: '',
    vehicle: '',
    fromCoords: null, // [lng, lat]
    toCoords: null
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Please select a suggestion for "From" and "To" to capture coordinates.');
  const fromInputRef = useRef(null);
  const toInputRef = useRef(null);

  useEffect(() => {
    // Attach Google Places Autocomplete listeners if script is loaded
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
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    // keep numeric fields numeric
    if (name === 'seats' || name === 'price') {
      setFormData(prev => ({ ...prev, [name]: value === '' ? '' : Number(value) }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handlePlaceChanged = (place, name) => {
    const address = place?.formatted_address || place?.name || '';
    const lat = place?.geometry?.location?.lat ? place.geometry.location.lat() : undefined;
    const lng = place?.geometry?.location?.lng ? place.geometry.location.lng() : undefined;

    setFormData(prev => ({
      ...prev,
      [name]: address,
      // store coords only if geometry exists
      ...(lat !== undefined && lng !== undefined ? { [`${name}Coords`]: [lng, lat] } : {})
    }));

    // clear status if coords captured
    if (lat !== undefined && lng !== undefined) {
      setStatusMessage('');
    }
  };

  // client-side geocode fallback using Google Maps Geocoder (keeps API key secret? - it's in frontend)
  const tryGeocode = (address) => {
    return new Promise((resolve) => {
      if (!window.google || !window.google.maps || !window.google.maps.Geocoder) {
        resolve(null);
        return;
      }
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ address }, (results, status) => {
        if (status === 'OK' && results && results[0] && results[0].geometry && results[0].geometry.location) {
          const loc = results[0].geometry.location;
          resolve([loc.lng(), loc.lat()]);
        } else {
          resolve(null);
        }
      });
    });
  };

  const buildDepartureISO = (localDatetime) => {
    // input type datetime-local returns "YYYY-MM-DDTHH:MM"
    if (!localDatetime) return null;
    const dt = new Date(localDatetime);
    if (isNaN(dt.getTime())) return null;
    return dt.toISOString();
  };

  const defaultCreateRide = async (payload) => {
    const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';
    const res = await fetch(`${baseUrl}/api/rides`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = (data && data.message) || `Create ride failed (status ${res.status})`;
      throw new Error(msg);
    }
    return data;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);

    try {
      // Basic validation
      if (!formData.from || !formData.to || !formData.departure || !formData.vehicle) {
        alert('Please fill required fields: From, To, Date & Time, Vehicle.');
        setIsSubmitting(false);
        return;
      }

      // Ensure coordinates exist; if not, try geocoding fallback
      let fromCoords = formData.fromCoords;
      let toCoords = formData.toCoords;

      if (!fromCoords) {
        setStatusMessage('Attempting to geocode "From" address...');
        fromCoords = await tryGeocode(formData.from);
      }
      if (!toCoords) {
        setStatusMessage(prev => (prev ? prev + ' Attempting to geocode "To" address...' : 'Attempting geocoding...'));
        toCoords = await tryGeocode(formData.to);
      }

      if (!fromCoords || !toCoords) {
        alert('Could not determine coordinates for From or To. Please select a suggestion from autocomplete or provide a more specific address.');
        setStatusMessage('Please select a suggestion from the dropdown to capture coordinates.');
        setIsSubmitting(false);
        return;
      }

      const departureISO = buildDepartureISO(formData.departure);
      if (!departureISO) {
        alert('Invalid date/time.');
        setIsSubmitting(false);
        return;
      }

      const payload = {
        startPoint: formData.from,
        startPointCoords: fromCoords,
        endPoint: formData.to,
        endPointCoords: toCoords,
        departureTime: departureISO,
        fare: Number(formData.price) || 0,
        seatCapacity: Number(formData.seats) || 1,
        vehicle: formData.vehicle,
        message: formData.message || ''
      };

      console.log('Creating ride payload:', payload);

      if (typeof onSubmit === 'function') {
        await onSubmit(payload);
      } else {
        await defaultCreateRide(payload);
        alert('Ride created successfully');
        // reset
        setFormData({
          from: '',
          to: '',
          departure: '',
          seats: 1,
          price: '',
          message: '',
          vehicle: '',
          fromCoords: null,
          toCoords: null
        });
        setStatusMessage('Please select a suggestion for "From" and "To" to capture coordinates.');
      }
    } catch (err) {
      console.error('Error submitting ride:', err);
      alert(err.message || 'Failed to submit ride — see console.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // convenience: show captured coords in small text
  const renderCoordsHint = () => {
    return (
      <div style={{ fontSize: 12, color: '#666', marginTop: 6 }}>
        {formData.fromCoords ? `From coords: [${formData.fromCoords.map(c => c.toFixed(5)).join(', ')}]` : ''}
        {formData.toCoords ? <span style={{ marginLeft: 12 }}>{`To coords: [${formData.toCoords.map(c => c.toFixed(5)).join(', ')}]`}</span> : ''}
      </div>
    );
  };

  return (
    <div style={{ maxWidth: 720, margin: '0 auto', padding: 16 }}>
      <form onSubmit={handleSubmit} style={{ background: '#fff', padding: 20, borderRadius: 8, boxShadow: '0 6px 18px rgba(0,0,0,0.06)' }}>
        <h2 style={{ fontSize: 20, marginBottom: 12 }}>Request a Ride</h2>

        <label style={{ display: 'block', marginBottom: 6 }}>From</label>
        <input
          ref={fromInputRef}
          type="text"
          name="from"
          value={formData.from}
          onChange={handleChange}
          placeholder="Select pickup place (choose suggestion)"
          style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }}
          required
        />

        <label style={{ display: 'block', marginTop: 12, marginBottom: 6 }}>To</label>
        <input
          ref={toInputRef}
          type="text"
          name="to"
          value={formData.to}
          onChange={handleChange}
          placeholder="Select drop-off place (choose suggestion)"
          style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }}
          required
        />

        {renderCoordsHint()}
        {statusMessage && <div style={{ marginTop: 8, color: '#b45309' }}>{statusMessage}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 16 }}>
          <div>
            <label style={{ display: 'block', marginBottom: 6 }}>Date & time</label>
            <input
              type="datetime-local"
              name="departure"
              value={formData.departure}
              onChange={handleChange}
              style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }}
              required
            />
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: 6 }}>Vehicle</label>
            <input
              type="text"
              name="vehicle"
              value={formData.vehicle}
              onChange={handleChange}
              placeholder="e.g. Swift Dzire"
              style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }}
              required
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 12 }}>
          <div>
            <label style={{ display: 'block', marginBottom: 6 }}>Seats</label>
            <input
              type="number"
              name="seats"
              min="1"
              max="8"
              value={formData.seats}
              onChange={handleChange}
              style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }}
              required
            />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: 6 }}>Price per seat (₹)</label>
            <input
              type="number"
              name="price"
              min="0"
              value={formData.price}
              onChange={handleChange}
              style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }}
              required
            />
          </div>
        </div>

        <div style={{ marginTop: 12 }}>
          <label style={{ display: 'block', marginBottom: 6 }}>Additional notes</label>
          <textarea
            name="message"
            value={formData.message}
            onChange={handleChange}
            rows={3}
            placeholder="Any special requirements or notes for the driver"
            style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }}
          />
        </div>

        <div style={{ marginTop: 14, textAlign: 'right' }}>
          <button
            type="submit"
            disabled={isSubmitting}
            style={{
              background: '#0ea5a4',
              color: '#fff',
              padding: '10px 16px',
              borderRadius: 6,
              border: 'none',
              cursor: isSubmitting ? 'not-allowed' : 'pointer'
            }}
          >
            {isSubmitting ? 'Requesting...' : 'Request Ride'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default RideRequestForm;
