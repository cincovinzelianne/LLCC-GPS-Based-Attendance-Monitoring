import { useEffect, useRef, useState } from 'react';

export function useGeolocation({ enabled = true } = {}) {
  const [pos, setPos] = useState(null);
  const [error, setError] = useState(null);
  const best = useRef(null);

  useEffect(() => {
    if (!enabled) return;
    if (!('geolocation' in navigator)) {
      setError('GEOLOCATION_UNSUPPORTED');
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (reading) => {
        const next = {
          lat: reading.coords.latitude,
          lng: reading.coords.longitude,
          accuracy: reading.coords.accuracy,
        };
        if (!best.current || next.accuracy <= best.current.accuracy) best.current = next;
        setPos(next);
        setError(null);
      },
      (e) => setError(e.code === 1 ? 'PERMISSION_DENIED' : e.code === 3 ? 'TIMEOUT' : 'POSITION_UNAVAILABLE'),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled]);

  return { pos, getBest: () => best.current, error };
}
