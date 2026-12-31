import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { PropertySummary } from '../types.ts';
import { formatInrCompact } from '../lib/format.ts';

interface PropertyMapProps {
  center?: [number, number];
  zoom?: number;
  properties?: PropertySummary[];
  onSelectProperty?: (id: number) => void;
  pickerValue?: { lat: number; lng: number } | null;
  onPickLocation?: (coords: { lat: number; lng: number }) => void;
  className?: string;
}

export function PropertyMap({
  center = [20.5937, 78.9629],
  zoom = 5,
  properties = [],
  onSelectProperty,
  pickerValue = null,
  onPickLocation,
  className = 'h-72 w-full',
}: PropertyMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = group;

    if (onPickLocation) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        onPickLocation({
          lat: Number(e.latlng.lat.toFixed(6)),
          lng: Number(e.latlng.lng.toFixed(6)),
        });
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
    // Initialize Leaflet map once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (pickerValue) {
      L.circleMarker([pickerValue.lat, pickerValue.lng], {
        radius: 10,
        fillColor: '#F7B731',
        color: '#1A1A1D',
        weight: 2.5,
        fillOpacity: 1,
      }).addTo(group);
      map.setView([pickerValue.lat, pickerValue.lng], Math.max(map.getZoom(), 12));
      return;
    }

    const validPoints: Array<[number, number]> = [];
    for (const prop of properties) {
      const lat = Number(prop.latitude);
      const lng = Number(prop.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      validPoints.push([lat, lng]);

      const marker = L.circleMarker([lat, lng], {
        radius: 8,
        fillColor: '#F7B731',
        color: '#1A1A1D',
        weight: 2,
        fillOpacity: 0.95,
      });

      const container = document.createElement('div');
      container.style.fontFamily = 'Plus Jakarta Sans, sans-serif';
      container.style.fontSize = '12px';

      const title = document.createElement('div');
      title.style.fontWeight = '600';
      title.style.color = '#1A1A1D';
      title.textContent = prop.title;

      const meta = document.createElement('div');
      meta.style.color = '#5A5A60';
      meta.style.marginTop = '2px';
      meta.textContent = `${prop.locality}, ${prop.city} · ${formatInrCompact(prop.priceInr, prop.intent)}`;

      container.appendChild(title);
      container.appendChild(meta);

      if (onSelectProperty) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'View Property';
        btn.style.marginTop = '6px';
        btn.style.padding = '4px 10px';
        btn.style.background = '#1A1A1D';
        btn.style.color = '#FFFFFF';
        btn.style.borderRadius = '6px';
        btn.style.cursor = 'pointer';
        btn.style.border = 'none';
        btn.style.fontSize = '11px';
        btn.onclick = () => onSelectProperty(prop.id);
        container.appendChild(btn);
      }

      marker.bindPopup(container);
      marker.addTo(group);
    }

    if (validPoints.length === 1) {
      map.setView(validPoints[0], 13);
    } else if (validPoints.length > 1) {
      map.fitBounds(L.latLngBounds(validPoints), { padding: [32, 32], maxZoom: 12 });
    }
  }, [properties, pickerValue, onSelectProperty]);

  return (
    <div className={`relative rounded-xl overflow-hidden border border-[#E5E0D5] bg-[#F2EFE9] ${className}`}>
      <div ref={containerRef} className="w-full h-full z-0" />
    </div>
  );
}
