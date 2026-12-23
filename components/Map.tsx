"use client";

import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import L from "leaflet";
import "leaflet.markercluster";
import { useEffect, useMemo, useRef, useState } from "react";
import { Circle, CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from "react-leaflet";
import type { Bounds, LatLng } from "@/lib/geo";
import { sectorStyle } from "@/lib/sectorStyle";
import type { Business } from "@/lib/types";

const KEY = process.env.NEXT_PUBLIC_ARCGIS_KEY;
const SATELLITE_URL = KEY
  ? `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=${KEY}`
  : "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const LABELS_URL =
  "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";
const OSM_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

const RATINGS = [
  { min: 4.5, color: "#22c55e", label: "4.5 ve üzeri" },
  { min: 4, color: "#3b82f6", label: "4.0 – 4.5" },
  { min: 3.5, color: "#eab308", label: "3.5 – 4.0" },
  { min: 0, color: "#ef4444", label: "3.5 altı" },
];
const NEW_COLOR = "#94a3b8";

const ratingColor = (r: number | null) =>
  r === null ? NEW_COLOR : RATINGS.find((x) => r >= x.min)!.color;

function makeIcon(sector: string, rating: number | null) {
  const { emoji, color } = sectorStyle(sector);
  const badge = rating === null
    ? `<span style="position:absolute;top:-3px;right:-3px;width:10px;height:10px;border-radius:999px;background:${NEW_COLOR};border:1px solid #0f172a;"></span>`
    : `<span style="position:absolute;top:-6px;right:-10px;padding:0 4px;border-radius:999px;background:${ratingColor(rating)};color:#0f172a;font-size:10px;font-weight:800;">${Number(rating).toFixed(1)}</span>`;

  return L.divIcon({
    className: "",
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: `<div style="position:relative;box-sizing:border-box;width:34px;height:34px;display:flex;align-items:center;justify-content:center;border-radius:999px;background:${color};border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.55);font-size:17px;">${emoji}${badge}</div>`,
  });
}

function clusterIcon(cluster: L.MarkerCluster) {
  return L.divIcon({
    className: "",
    iconSize: [40, 40],
    html: `<div style="box-sizing:border-box;width:40px;height:40px;display:flex;align-items:center;justify-content:center;border-radius:999px;background:#0f172a;color:#fff;font-weight:800;font-size:13px;border:3px solid #00b8d9;">${cluster.getChildCount()}</div>`,
  });
}

function Markers({ items, onSelect }: { items: Business[]; onSelect: (b: Business) => void }) {
  const map = useMap();

  useEffect(() => {
    const group = L.markerClusterGroup({
      showCoverageOnHover: false,
      chunkedLoading: true,
      maxClusterRadius: 50,
      iconCreateFunction: clusterIcon,
    });
    group.addLayers(
      items.map((b) =>
        L.marker([b.lat, b.lng], { icon: makeIcon(b.sector, b.avg_rating), title: b.name })
          .on("click", () => onSelect(b))
      )
    );
    map.addLayer(group);
    return () => { map.removeLayer(group); };
  }, [map, items, onSelect]);

  return null;
}

function Controller({ camera, onPick }: { camera: Bounds | null; onPick: (p: LatLng) => void }) {
  const map = useMap();

  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);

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
  const [useFallback, setUseFallback] = useState(false);
  const errors = useRef(0);

  const validItems = useMemo(
    () => items.filter((b) => Number.isFinite(b.lat) && Number.isFinite(b.lng)),
    [items]
  );

  return (
    <div className="relative h-full w-full">
      <MapContainer center={[39, 35]} zoom={6} maxZoom={19} className="h-full w-full" style={{ background: "#0f172a" }}>
        {useFallback ? (
          <TileLayer
            key="osm"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url={OSM_URL}
            maxZoom={19}
          />
        ) : (
          <>
            <TileLayer
              key="satellite"
              attribution="Powered by Esri | Esri, Vantor, Earthstar Geographics, GIS User Community"
              url={SATELLITE_URL}
              maxZoom={19}
              eventHandlers={{
                // Tek bir karo hatasında değil, art arda hatalarda yedeğe geç
                tileerror: () => { if (++errors.current >= 8) setUseFallback(true); },
                tileload: () => { errors.current = 0; },
              }}
            />
            <TileLayer key="labels" url={LABELS_URL} maxZoom={19} opacity={0.85} />
          </>
        )}

        <Controller camera={camera} onPick={onPick} />
        <Markers items={validItems} onSelect={onSelect} />

        {point && (
          <>
            <Circle center={point} radius={radiusKm * 1000} interactive={false}
              pathOptions={{ color: "#00b8d9", fillOpacity: 0.08 }} />
            <CircleMarker center={point} radius={8} interactive={false}
              pathOptions={{ color: "#fff", fillColor: "#183153", fillOpacity: 1 }} />
          </>
        )}
      </MapContainer>

      <ul className="pointer-events-none absolute bottom-6 right-2 z-[1000] space-y-1 rounded-lg bg-slate-900/85 p-2 text-xs text-white">
        {[...RATINGS, { color: NEW_COLOR, label: "Yeni" }].map((r) => (
          <li key={r.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.color }} />
            {r.label}
          </li>
        ))}
      </ul>
    </div>
  );
}