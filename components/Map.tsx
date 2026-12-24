"use client";

import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import L from "leaflet";
import "leaflet.markercluster";
import { useEffect } from "react";
import { Circle, CircleMarker, LayerGroup, LayersControl, MapContainer, TileLayer, useMap, useMapEvents } from "react-leaflet";
import type { Bounds, LatLng } from "@/lib/geo";
import { sectorStyle } from "@/lib/sectorStyle";
import type { Business } from "@/lib/types";

export type MapView = { s: number; w: number; n: number; e: number; zoom: number };
export type Cluster = { lat: number; lng: number; total: number };

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
const KEY = process.env.NEXT_PUBLIC_ARCGIS_KEY;
const SATELLITE_URL = KEY
  ? `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=${KEY}`
  : `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`;
const PLACES_URL = `${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`;
const OSM_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const NAME_ZOOM = 18; // bu yakınlıkta kümeler açılır, adlar görünür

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
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<div style="position:relative;box-sizing:border-box;width:30px;height:30px;display:flex;align-items:center;justify-content:center;border-radius:999px;background:${color};border:2px solid #fff;font-size:15px;">${emoji}${badge}</div>`,
  });
}

function countIcon(count: number) {
  const text = count >= 10000 ? `${Math.round(count / 1000)}B` : String(count);
  return L.divIcon({
    className: "",
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    html: `<div style="box-sizing:border-box;width:36px;height:36px;display:flex;align-items:center;justify-content:center;border-radius:999px;background:rgba(15,23,42,.85);color:#fff;font-weight:800;font-size:11px;border:2px solid #00b8d9;">${text}</div>`,
  });
}

// Yer adlarını işaretlerin üstünde gösterir
function Labels() {
  const map = useMap();
  if (!map.getPane("adlar")) {
    const pane = map.createPane("adlar");
    pane.style.zIndex = "640";
    pane.style.pointerEvents = "none";
  }
  return <TileLayer pane="adlar" url={PLACES_URL} maxZoom={20} maxNativeZoom={18} opacity={0.85} />;
}

function Markers({ items, clusters, onSelect }: { items: Business[]; clusters: Cluster[]; onSelect: (b: Business) => void }) {
  const map = useMap();

  useEffect(() => {
    const group = L.markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 40,
      disableClusteringAtZoom: NAME_ZOOM,
      iconCreateFunction: (c) => countIcon(c.getChildCount()),
    });
    const named = map.getZoom() >= NAME_ZOOM;
    group.addLayers(items.map((b) => {
      const marker = L.marker([b.lat, b.lng], { icon: makeIcon(b.sector, b.avg_rating), title: b.name })
        .on("click", () => onSelect(b));
      if (named) {
        const name = document.createElement("span"); // ad düz metin olarak eklenir
        name.textContent = b.name;
        marker.bindTooltip(name, { permanent: true, direction: "right", offset: [14, 0] });
      }
      return marker;
    }));
    map.addLayer(group);
    return () => { map.removeLayer(group); };
  }, [map, items, onSelect]);

  useEffect(() => {
    const layer = L.layerGroup(clusters.map((c) =>
      L.marker([c.lat, c.lng], { icon: countIcon(Number(c.total)) })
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
    if (camera) map.flyToBounds(camera, { padding: [30, 30], maxZoom: camera[0][0] === camera[1][0] && camera[0][1] === camera[1][1] ? 18 : 16, duration: 1.2 });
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
  return (
    <div className="relative h-full w-full">
      <MapContainer center={[39, 35]} zoom={6} maxZoom={20} className="h-full w-full" style={{ background: "#0f172a" }}>
        <LayersControl position="topright">
          <LayersControl.BaseLayer checked name="Uydu">
            <LayerGroup>
              <TileLayer url={SATELLITE_URL} maxZoom={20} maxNativeZoom={18}
                attribution="Powered by Esri | Esri, Vantor, Earthstar Geographics, GIS User Community" />
              <Labels />
            </LayerGroup>
          </LayersControl.BaseLayer>
          <LayersControl.BaseLayer name="Sokak haritası">
            <TileLayer url={OSM_URL} maxZoom={20} maxNativeZoom={19}
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
          </LayersControl.BaseLayer>
        </LayersControl>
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