"use client";

import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import L from "leaflet";
import "leaflet.markercluster";
import { useEffect, useRef, useState } from "react";
import { Circle, CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from "react-leaflet";
import type { Bounds, LatLng } from "@/lib/geo";
import { sectorStyle } from "@/lib/sectorStyle";
import type { Business } from "@/lib/types";

export type MapView = { s: number; w: number; n: number; e: number; zoom: number };
export type Cluster = { lat: number; lng: number; total: number };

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

function makeIcon(sector: string, rating: number | null) {
  const { emoji, color } = sectorStyle(sector);
  const badge = rating === null
    ? `<span style="position:absolute;top:-3px;right:-3px;width:10px;height:10px;border-radius:999px;background:${NEW_COLOR};"></span>`
    : `<span style="position:absolute;top:-6px;right:-10px;padding:0 4px;border-radius:999px;background:${RATINGS.find((x) => rating >= x.min)!.color};color:#0f172a;font-size:10px;font-weight:800;">${Number(rating).toFixed(1)}</span>`;
  return L.divIcon({
    className: "",
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: `<div style="position:relative;box-sizing:border-box;width:34px;height:34px;display:flex;align-items:center;justify-content:center;border-radius:999px;background:${color};border:2px solid #fff;font-size:17px;">${emoji}${badge}</div>`,
  });
}

function countIcon(count: number) {
  return L.divIcon({
    className: "",
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    html: `<div style="box-sizing:border-box;width:44px;height:44px;display:flex;align-items:center;justify-content:center;border-radius:999px;background:#0f172a;color:#fff;font-weight:800;font-size:12px;border:3px solid #00b8d9;">${count}</div>`,
  });
}

function Markers({ items, clusters, onSelect }: { items: Business[]; clusters: Cluster[]; onSelect: (b: Business) => void }) {
  const map = useMap();

  useEffect(() => {
    const group = L.markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 50,
      iconCreateFunction: (c) => countIcon(c.getChildCount()),
    });
    group.addLayers(items.map((b) =>
      L.marker([b.lat, b.lng], { icon: makeIcon(b.sector, b.avg_rating), title: b.name })
        .on("click", () => onSelect(b))));
    map.addLayer(group);
    return () => { map.removeLayer(group); };
  }, [map, items, onSelect]);

  useEffect(() => {
    const layer = L.layerGroup(clusters.map((c) =>
      L.marker([c.lat, c.lng], { icon: countIcon(c.total) })
        .on("click", () => map.flyTo([c.lat, c.lng], map.getZoom() + 2))));
    layer.addTo(map);
    return () => { layer.remove(); };
  }, [map, clusters]);

  return null;
}

function Controller({ camera, onPick, onView }: {
  camera: Bounds | null; onPick: (p: LatLng) => void; onView: (v: MapView) => void;
}) {
  const map = useMapEvents({
    moveend() { report(); },
    click(e) {
      const p = e.latlng.wrap();
      if (map.getZoom() < 13) map.flyTo(p, 15, { duration: 1.2 });
      onPick({ lat: p.lat, lng: p.lng });
    },
  });

  function report() {
    const b = map.getBounds();
    onView({ s: b.getSouth(), w: b.getWest(), n: b.getNorth(), e: b.getEast(), zoom: map.getZoom() });
  }

  useEffect(() => {
    report();
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);

  useEffect(() => {
    if (camera) map.flyToBounds(camera, { padding: [30, 30], maxZoom: 16, duration: 1.2 });
  }, [camera, map]);

  return null;
}

type Props = {
  items: Business[];
  clusters: Cluster[];
  camera: Bounds | null;
  point: LatLng | null;
  radiusKm: number;
  onPick: (p: LatLng) => void;
  onSelect: (b: Business) => void;
  onView: (v: MapView) => void;
};

export default function Map({ items, clusters, camera, point, radiusKm, onPick, onSelect, onView }: Props) {
  const [useFallback, setUseFallback] = useState(false);
  const errors = useRef(0);

  return (
    <div className="relative h-full w-full">
      <MapContainer center={[39, 35]} zoom={6} maxZoom={19} className="h-full w-full" style={{ background: "#0f172a" }}>
        {useFallback ? (
          <TileLayer key="osm" url={OSM_URL} maxZoom={19}
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
        ) : (
          <>
            <TileLayer key="sat" url={SATELLITE_URL} maxZoom={19}
              attribution="Powered by Esri | Esri, Vantor, Earthstar Geographics, GIS User Community"
              eventHandlers={{
                tileerror: () => { if (++errors.current >= 8) setUseFallback(true); },
                tileload: () => { errors.current = 0; },
              }} />
            <TileLayer key="labels" url={LABELS_URL} maxZoom={19} opacity={0.85} />
          </>
        )}
        <Controller camera={camera} onPick={onPick} onView={onView} />
        <Markers items={items} clusters={clusters} onSelect={onSelect} />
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
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.color }} />{r.label}
          </li>
        ))}
      </ul>
    </div>
  );
}