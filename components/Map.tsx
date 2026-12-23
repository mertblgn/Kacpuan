"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo, useState } from "react";
import { Circle, CircleMarker, MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import type { Bounds, LatLng } from "@/lib/geo";
import type { Business } from "@/lib/types";

const SATELLITE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const LABELS_URL =
  "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";
const FALLBACK_OSM_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

function pinColor(rating: number | null) {
  if (rating === null) return "#94a3b8";
  if (rating >= 4.5) return "#22c55e";
  if (rating >= 4.0) return "#3b82f6";
  if (rating >= 3.5) return "#eab308";
  return "#ef4444";
}

function makeIcon(rating: number | null, zoom: number) {
  const color = pinColor(rating);
  const label = rating === null ? "•" : Number(rating).toFixed(1);

  if (zoom < 9) {
    return L.divIcon({
      className: "",
      iconSize: [14, 14],
      iconAnchor: [7, 7],
      html: `<div style="width:14px;height:14px;border-radius:999px;background:${color};border:2px solid #0f172a;box-shadow:0 1px 4px rgba(0,0,0,.6);"></div>`,
    });
  }

  return L.divIcon({
    className: "",
    iconSize: [44, 24],
    iconAnchor: [22, 12],
    html: `<div style="display:inline-flex;align-items:center;justify-content:center;padding:2px 7px;border-radius:999px;background:#0f172a;color:#fff;font-size:11px;font-weight:700;border:2px solid ${color};box-shadow:0 2px 6px rgba(0,0,0,.55);white-space:nowrap;">${label}</div>`,
  });
}

function Controller({
  camera,
  onPick,
  onZoomChange,
}: {
  camera: Bounds | null;
  onPick: (p: LatLng) => void;
  onZoomChange: (z: number) => void;
}) {
  const map = useMap();

  useEffect(() => {
    onZoomChange(map.getZoom());
    const t = window.setTimeout(() => map.invalidateSize(), 150);

    const container = map.getContainer();
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(container);

    return () => {
      window.clearTimeout(t);
      ro.disconnect();
    };
  }, [map, onZoomChange]);

  useEffect(() => {
    if (camera) map.flyToBounds(camera, { padding: [30, 30], maxZoom: 16, duration: 1.2 });
  }, [camera, map]);

  useMapEvents({
    zoomend() {
      onZoomChange(map.getZoom());
    },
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
  const [zoom, setZoom] = useState(6);
  const [useFallback, setUseFallback] = useState(false);

  const validItems = useMemo(
    () =>
      items.filter(
        (b) =>
          typeof b.lat === "number" &&
          typeof b.lng === "number" &&
          Number.isFinite(b.lat) &&
          Number.isFinite(b.lng)
      ),
    [items]
  );

  const handleTileError = () => {
    setUseFallback(true);
  };

  return (
    <MapContainer
      center={[39, 35]}
      zoom={6}
      className="h-full w-full"
      style={{ background: "#0f172a", minHeight: "360px" }}
    >
      {!useFallback ? (
        <>
          <TileLayer
            attribution="Tiles &copy; Esri"
            url={SATELLITE_URL}
            maxZoom={19}
            eventHandlers={{ tileerror: handleTileError }}
          />
          <TileLayer
            attribution="Labels &copy; Esri"
            url={LABELS_URL}
            maxZoom={19}
            opacity={0.85}
            eventHandlers={{ tileerror: handleTileError }}
          />
        </>
      ) : (
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url={FALLBACK_OSM_URL}
          maxZoom={19}
        />
      )}

      <Controller camera={camera} onPick={onPick} onZoomChange={setZoom} />

      {point && (
        <>
          <Circle
            center={point}
            radius={radiusKm * 1000}
            interactive={false}
            pathOptions={{ color: "#00b8d9", fillOpacity: 0.08 }}
          />
          <CircleMarker
            center={point}
            radius={8}
            interactive={false}
            pathOptions={{ color: "#fff", fillColor: "#183153", fillOpacity: 1 }}
          />
        </>
      )}

      {validItems.map((b) => (
        <Marker
          key={b.id}
          position={[b.lat, b.lng]}
          icon={makeIcon(b.avg_rating, zoom)}
          title={b.name}
          eventHandlers={{ click: () => onSelect(b) }}
        />
      ))}
    </MapContainer>
  );
}