import { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Circle, Marker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const defaultIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

function ClickPicker({ onPick }) {
  useMapEvents({ click: (event) => onPick(event.latlng.lat, event.latlng.lng) });
  return null;
}

function MapCenterUpdater({ lat, lng }) {
  const map = useMap();
  useEffect(() => {
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      map.setView([lat, lng], Math.max(map.getZoom(), 17), { animate: true });
    }
  }, [lat, lng, map]);
  return null;
}

export default function MapPicker({ lat, lng, radius = 100, onPick, accuracy }) {
  const hasPosition = Number.isFinite(lat) && Number.isFinite(lng);
  const center = useMemo(() => [lat ?? 14.5995, lng ?? 120.9842], [lat, lng]);
  useEffect(() => {
    L.Marker.prototype.options.icon = defaultIcon;
  }, []);
  return (
    <MapContainer center={center} zoom={hasPosition ? 17 : 12} style={{ height: 320 }}>
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution="&copy; OpenStreetMap contributors"
      />
      <MapCenterUpdater lat={lat} lng={lng} />
      {hasPosition && (
        <>
          <Marker position={[lat, lng]} />
          <Circle center={[lat, lng]} radius={radius} pathOptions={{ color: '#2563eb', fillOpacity: 0.12 }} />
          {accuracy != null && <Circle center={[lat, lng]} radius={accuracy} pathOptions={{ color: '#f97316', dashArray: '5' }} />}
        </>
      )}
      <ClickPicker onPick={onPick} />
    </MapContainer>
  );
}
