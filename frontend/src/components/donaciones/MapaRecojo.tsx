import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import type { RecojoDetalle } from '../../types/donacion.types';
import {
  ETIQUETA_ESTADO_RECOJO,
  ETIQUETA_FINANCIADO,
  ETIQUETA_TAMANO_CARGA,
  ETIQUETA_TRANSPORTE,
} from '../../utils/donacionFormat';

delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

const pinIcon = L.icon({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const CENTRO_LA_PAZ: [number, number] = [-16.5, -68.15];

function ResizeMap() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    const invalidate = () => {
      requestAnimationFrame(() => map.invalidateSize({ pan: false, debounceMoveend: true }));
    };
    invalidate();
    const observer = new ResizeObserver(invalidate);
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);
  return null;
}

function Recenter({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, map.getZoom(), { animate: true });
  }, [center[0], center[1], map]);
  return null;
}

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

interface MapaSelectorProps {
  lat: number | null;
  lng: number | null;
  onSelect: (lat: number, lng: number) => void;
  altura?: string;
  soloLectura?: boolean;
  etiqueta?: string;
}

export const MapaSelectorUbicacion = ({ lat, lng, onSelect, altura = '240px', soloLectura = false, etiqueta = 'recojo' }: MapaSelectorProps) => {
  const centro: [number, number] = lat !== null && lng !== null ? [lat, lng] : CENTRO_LA_PAZ;

  const usarMiUbicacion = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      onSelect(Number(pos.coords.latitude.toFixed(6)), Number(pos.coords.longitude.toFixed(6)));
    });
  };

  return (
    <div className="space-y-2">
      {!soloLectura && <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
        <span>Haz clic en el mapa para marcar el punto de {etiqueta}.</span>
        <button
          type="button"
          onClick={usarMiUbicacion}
          className="rounded-lg border border-border bg-surface px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary-soft"
        >
          📍 Usar mi ubicación actual
        </button>
      </div>}
      <div
        className="relative z-0 overflow-hidden rounded-xl border border-border bg-surface-elevated"
        style={{ height: altura, width: '100%' }}
      >
        <MapContainer center={centro} zoom={14} scrollWheelZoom style={{ height: '100%', width: '100%' }}>
          <ResizeMap />
          <Recenter center={centro} />
          {!soloLectura && <ClickHandler onPick={onSelect} />}
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {lat !== null && lng !== null && (
            <Marker position={[lat, lng]} icon={pinIcon}>
              <Popup>
                <div className="text-xs font-semibold text-night">
                  Punto marcado<br />
                  <span className="font-mono text-[10px]">
                    {lat.toFixed(5)}, {lng.toFixed(5)}
                  </span>
                </div>
              </Popup>
            </Marker>
          )}
        </MapContainer>
      </div>
      {lat !== null && lng !== null && (
        <p className="font-mono text-[11px] text-text-muted">
          Coordenadas: Lat {lat.toFixed(5)} · Lng {lng.toFixed(5)}
        </p>
      )}
    </div>
  );
};

interface MapaRecojosListaProps {
  recojos: RecojoDetalle[];
  altura?: string;
  soloLectura?: boolean;
  etiqueta?: string;
  donacionDestacadaId?: number | null;
}

export const MapaRecojosLista = ({
  recojos,
  altura = '420px',
  donacionDestacadaId = null,
}: MapaRecojosListaProps) => {
  const conCoords = recojos.filter((r) => r.latitud !== null && r.longitud !== null);
  const destacada = donacionDestacadaId
    ? conCoords.find((r) => r.id_donacion === donacionDestacadaId)
    : null;
  const centro: [number, number] = destacada
    ? [destacada.latitud!, destacada.longitud!]
    : conCoords.length > 0
      ? [conCoords[0].latitud!, conCoords[0].longitud!]
      : CENTRO_LA_PAZ;

  return (
    <div
      className="relative z-0 overflow-hidden rounded-2xl border border-border bg-surface-elevated shadow-soft"
      style={{ height: altura, width: '100%' }}
    >
      <MapContainer center={centro} zoom={destacada ? 15 : 13} scrollWheelZoom style={{ height: '100%', width: '100%' }}>
        <ResizeMap />
        <Recenter center={centro} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {conCoords.map((r) => (
          <Marker key={r.id_recojo} position={[r.latitud!, r.longitud!]} icon={pinIcon}>
            <Popup>
              <div className="min-w-[210px] space-y-1 p-1 text-xs text-night">
                <p className="font-bold text-sm">
                  {r.donacion_codigo || `Donación #${r.id_donacion}`}
                </p>
                <p className="font-semibold text-emerald-700">{ETIQUETA_ESTADO_RECOJO[r.estado_recojo]}</p>
                <p><strong>Dirección:</strong> {r.direccion_recojo}</p>
                <p><strong>Qué se recoge:</strong> {r.descripcion_carga}</p>
                <p><strong>Tamaño:</strong> {ETIQUETA_TAMANO_CARGA[r.tamano_carga]}</p>
                {r.voluntario_nombre && <p><strong>Voluntario:</strong> {r.voluntario_nombre}</p>}
                <p>
                  <strong>Transporte:</strong> {ETIQUETA_TRANSPORTE[r.tipo_transporte]}
                  {r.costo_transporte_bob > 0 ? ` · ${r.costo_transporte_bob.toFixed(2)} Bs` : ' · 0 Bs'}
                </p>
                <p className="text-[11px] text-night/70">{ETIQUETA_FINANCIADO[r.financiado_por]}</p>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
};

export default MapaRecojosLista;
