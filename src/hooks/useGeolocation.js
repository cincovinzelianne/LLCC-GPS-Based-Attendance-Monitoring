import { useEffect, useRef, useState } from 'react';

export function useGeolocation({ enabled = true } = {}) {
  const [pos, setPos] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const current = useRef(null);

  function recordPosition(reading) {
    const next = {
      lat: reading.coords.latitude,
      lng: reading.coords.longitude,
      accuracy: reading.coords.accuracy,
      timestamp: reading.timestamp,
    };
    current.current = next;
    setPos(next);
    setError(null);
  }

  function recordError(readingError) {
    setError(readingError.code === 1 ? 'PERMISSION_DENIED' : readingError.code === 3 ? 'TIMEOUT' : 'POSITION_UNAVAILABLE');
  }

  useEffect(() => {
    if (!enabled) return;
    if (!('geolocation' in navigator)) {
      setError('GEOLOCATION_UNSUPPORTED');
      return;
    }
    const id = navigator.geolocation.watchPosition(
      recordPosition,
      recordError,
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled]);

  function refresh() {
    if (!('geolocation' in navigator)) {
      setError('GEOLOCATION_UNSUPPORTED');
      return;
    }
    setRefreshing(true);
    navigator.geolocation.getCurrentPosition(
      (reading) => {
        recordPosition(reading);
        setRefreshing(false);
      },
      (readingError) => {
        recordError(readingError);
        setRefreshing(false);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
  }

  return { pos, getCurrent: () => current.current, error, refresh, refreshing };
}
