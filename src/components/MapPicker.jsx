import { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, Circle, CircleMarker, Marker, Pane, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const defaultIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

let lastGeocodeRequestAt = 0;

function ClickPicker({ onPick }) {
  useMapEvents({ click: (event) => onPick(event.latlng.lat, event.latlng.lng) });
  return null;
}

function LocationSearch({ onPick }) {
  const [query, setQuery] = useState('');
  const [searchVersion, setSearchVersion] = useState(0);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const selectedPlaceLabel = useRef('');

  useEffect(() => {
    const searchTerm = query.trim();
    if (searchTerm && searchTerm === selectedPlaceLabel.current) {
      setResults([]);
      setLoading(false);
      setError('');
      return undefined;
    }
    selectedPlaceLabel.current = '';
    if (searchTerm.length < 3) {
      setResults([]);
      setLoading(false);
      setError('');
      return undefined;
    }

    const controller = new AbortController();
    const delay = Math.max(800, 1100 - (Date.now() - lastGeocodeRequestAt));
    const timeout = window.setTimeout(async () => {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({
        q: searchTerm,
        format: 'jsonv2',
        addressdetails: '1',
        namedetails: '1',
        limit: '5',
      });
      try {
        lastGeocodeRequestAt = Date.now();
        const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
          headers: { Accept: 'application/json', 'Accept-Language': 'en' },
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('Location search is temporarily unavailable. Try again shortly.');
        const places = await response.json();
        if (!Array.isArray(places)) throw new Error('Location search returned an invalid response.');
        setResults(places);
        if (places.length === 0) setError('No matching places found. Try a nearby landmark or full address.');
      } catch (searchError) {
        if (searchError.name !== 'AbortError') {
          setResults([]);
          setError(searchError.message || 'Could not search for this location.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, delay);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [query, searchVersion]);

  function choosePlace(place) {
    const lat = Number(place.lat);
    const lng = Number(place.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setError('This search result does not have a usable map location.');
      return;
    }
    const label = place.name || place.display_name || '';
    selectedPlaceLabel.current = label;
    onPick(lat, lng);
    setQuery(label);
    setResults([]);
    setError('');
  }

  return (
    <div className="map-search-control" onClick={(event) => event.stopPropagation()} onMouseDown={(event) => event.stopPropagation()} onTouchStart={(event) => event.stopPropagation()}>
      <form className="map-search-form" onSubmit={(event) => { event.preventDefault(); setSearchVersion((version) => version + 1); }}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" />
        </svg>
        <input
          aria-label="Search places and establishments"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search a place or establishment"
          autoComplete="off"
        />
        {query && <button className="map-search-clear" type="button" aria-label="Clear search" onClick={() => setQuery('')}>×</button>}
        <button className="map-search-submit" type="submit" disabled={query.trim().length < 3 || loading}>
          {loading ? 'Searching' : 'Search'}
        </button>
      </form>
      {loading && <p className="map-search-message">Finding nearby places…</p>}
      {error && <p className="map-search-message map-search-error" role="status">{error}</p>}
      {results.length > 0 && (
        <ul className="map-search-results" aria-label="Location search results">
          {results.map((place) => {
            const displayName = place.display_name || place.name || 'Unnamed place';
            return (
              <li key={place.place_id}>
                <button type="button" onClick={() => choosePlace(place)}>
                  <strong>{place.name || displayName.split(',')[0]}</strong>
                  <span>{displayName}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <span className="map-search-attribution">Place search by OpenStreetMap</span>
    </div>
  );
}

function MapCenterUpdater({ lat, lng, gpsPosition }) {
  const map = useMap();
  useEffect(() => {
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      if (Number.isFinite(gpsPosition?.lat) && Number.isFinite(gpsPosition?.lng)) {
        const venuePosition = L.latLng(lat, lng);
        const currentPosition = L.latLng(gpsPosition.lat, gpsPosition.lng);
        const bounds = map.getBounds();
        if (!bounds.contains(venuePosition) || !bounds.contains(currentPosition)) {
          map.fitBounds(L.latLngBounds(venuePosition, currentPosition).pad(0.25), { maxZoom: 17, animate: true });
        }
      } else {
        map.setView([lat, lng], Math.max(map.getZoom(), 17), { animate: true });
      }
    }
  }, [lat, lng, gpsPosition, map]);
  return null;
}

export default function MapPicker({ lat, lng, radius = 100, onPick, accuracy, searchable = false, gpsPosition, venueLabel = 'Venue location' }) {
  const hasPosition = Number.isFinite(lat) && Number.isFinite(lng);
  const hasGpsPosition = Number.isFinite(gpsPosition?.lat) && Number.isFinite(gpsPosition?.lng);
  const center = useMemo(() => [lat ?? 14.5995, lng ?? 120.9842], [lat, lng]);
  useEffect(() => {
    L.Marker.prototype.options.icon = defaultIcon;
  }, []);
  return (
    <MapContainer center={center} zoom={hasPosition ? 17 : 12} style={{ height: 320 }}>
      <TileLayer
        url="https://tile.openstreetmap.de/{z}/{x}/{y}.png"
        maxZoom={19}
        attribution="&copy; OpenStreetMap contributors &middot; tiles by OpenStreetMap Deutschland"
      />
      <MapCenterUpdater lat={lat} lng={lng} gpsPosition={gpsPosition} />
      {searchable && <LocationSearch onPick={onPick} />}
      {hasPosition && (
        <>
          <Marker position={[lat, lng]} title={venueLabel}>
            <Tooltip>{venueLabel}</Tooltip>
          </Marker>
          <Circle center={[lat, lng]} radius={radius} pathOptions={{ color: '#2563eb', fillOpacity: 0.12 }} />
          {accuracy != null && !hasGpsPosition && <Circle center={[lat, lng]} radius={accuracy} pathOptions={{ color: '#f97316', dashArray: '5' }} />}
        </>
      )}
      {hasGpsPosition && (
        <>
          <Circle center={[gpsPosition.lat, gpsPosition.lng]} radius={gpsPosition.accuracy} pathOptions={{ color: '#e98224', fillColor: '#f5ad55', fillOpacity: 0.16, dashArray: '5' }} />
          <Pane name="gps-position-marker" style={{ zIndex: 625 }}>
            <CircleMarker center={[gpsPosition.lat, gpsPosition.lng]} radius={7} pathOptions={{ color: '#fff', weight: 3, fillColor: '#159a65', fillOpacity: 1 }}>
              <Tooltip direction="top">Your current GPS location</Tooltip>
            </CircleMarker>
          </Pane>
        </>
      )}
      <ClickPicker onPick={onPick} />
    </MapContainer>
  );
}
