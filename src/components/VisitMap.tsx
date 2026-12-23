import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { formatVnd } from '@/domain';
import type { spendingByPlace } from '@/domain/places';

export default function VisitMap({ rows, selected, select }: {
  rows: ReturnType<typeof spendingByPlace>;
  selected: number | null;
  select: (index: number) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const markers = useRef<L.Marker[]>([]);
  const mapRef = useRef<L.Map | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const map = L.map(container.current!, { scrollWheelZoom: false });
    mapRef.current = map;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).on('tileerror', () => setFailed(true)).on('tileload', () => setFailed(false)).addTo(map);
    markers.current = rows.map(({ place, amount }, index) => {
      const label = document.createElement('strong');
      label.textContent = place.name.split(',')[0] + ' · ' + formatVnd(amount);
      const icon = L.divIcon({
        html: String(index + 1), iconSize: [32, 32],
        className: 'rounded-full border-2 border-border bg-primary text-primary-foreground text-center font-bold text-sm leading-7 shadow-surface',
      });
      return L.marker([place.lat, place.lon], { icon, title: label.textContent })
        .addTo(map).on('click', () => select(index)).bindPopup(label, { offset: [0, -12] });
    });
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container.current!);
    return () => {
      observer.disconnect();
      map.remove();
    };
  }, [rows, select]);

  useEffect(() => {
    const map = mapRef.current!;
    const marker = selected === null ? undefined : markers.current[selected];
    if (marker) {
      map.setView(marker.getLatLng(), 16, { animate: false });
      marker.openPopup();
    } else {
      map.closePopup();
      map.fitBounds(L.latLngBounds(markers.current.map(m => m.getLatLng())), {
        padding: [32, 32], maxZoom: 15, animate: false,
      });
    }
  }, [rows, selected]);

  return (
    <>
      <div ref={container} aria-label="Bản đồ các nơi đã ghé" className="isolate h-60 rounded-tile border-2 border-border text-black" />
      {failed && <p role="status" className="text-xs">Không tải được bản đồ nền. Bạn vẫn có thể xem danh sách bên dưới.</p>}
    </>
  );
}
