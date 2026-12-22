"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect } from "react";
import { Circle, CircleMarker, MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import type { Bounds, LatLng } from "@/lib/geo";
import type { Business } from "@/lib/types";

function icon(rating: number | null) {
  const tone = rating === null ? "new" : rating >= 4 ? "good" : rating >= 3 ? "mid" : "bad";
  const text = rating === null ? "Yeni" : Number(rating).toFixed(1);
  return L.divIcon({ className: "", iconSize: [0, 0], html: `<div class="pin pin-${tone}">${text}</div>` });
}

function Controller({ camera, onPick }: { camera: Bounds | null; onPick: (p: LatLng) => void }) {
  const map = useMap();
  useEffect(() => {
    if (camera) map.flyToBounds(camera, { padding: [30, 30], maxZoom: 16, duration: 1.2 });
  }, [camera, map]);
  useMapEvents({
    click(e) {
      const p = e.latlng.wrap();
      if (map.getZoom() < 13) map.flyTo(p, 15, { duration: 1.2 });
      onPick({ lat: p.lat, lng: p.lng });
    },
  });
  return null;
}

type Props = {
  items: Business[];
  camera: Bounds | null;
  point: LatLng | null;
  radiusKm: number;
  onPick: (p: LatLng) => void;
  onSelect: (b: Business) => void;
};

export default function Map({ items, camera, point, radiusKm, onPick, onSelect }: Props) {
  return (
    <MapContainer center={[39, 35]} zoom={6} className="h-full w-full">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Controller camera={camera} onPick={onPick} />
      {point && (
        <>
          <Circle center={point} radius={radiusKm * 1000} interactive={false} pathOptions={{ color: "#00b8d9", fillOpacity: 0.08 }} />
          <CircleMarker center={point} radius={8} interactive={false} pathOptions={{ color: "#fff", fillColor: "#183153", fillOpacity: 1 }} />
        </>
      )}
      {items.map((b) => (
        <Marker key={b.id} position={[b.lat, b.lng]} icon={icon(b.avg_rating)} title={b.name} eventHandlers={{ click: () => onSelect(b) }} />
      ))}
    </MapContainer>
  );
}
