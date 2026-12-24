"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { MapContainer, Marker, TileLayer, useMapEvents } from "react-leaflet";

const icon = L.divIcon({
  className: "",
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  html: `<div style="width:22px;height:22px;box-sizing:border-box;border-radius:999px;background:#ef4444;border:3px solid #fff;"></div>`,
});

type Props = { lat: number; lng: number; onChange: (lat: number, lng: number) => void };

function ClickToMove({ onChange }: Pick<Props, "onChange">) {
  useMapEvents({ click: (e) => onChange(e.latlng.lat, e.latlng.lng) });
  return null;
}

export default function LocationPicker({ lat, lng, onChange }: Props) {
  return (
    <MapContainer center={[lat, lng]} zoom={18} maxZoom={19} style={{ height: 320 }}>
      <TileLayer attribution="Powered by Esri" maxZoom={19} maxNativeZoom={18}
        url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" />
      <Marker position={[lat, lng]} icon={icon} draggable
        eventHandlers={{ dragend: (e) => { const p = e.target.getLatLng(); onChange(p.lat, p.lng); } }} />
      <ClickToMove onChange={onChange} />
    </MapContainer>
  );
}