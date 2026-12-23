import { LocateFixed, MapPin, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Place, Trip } from '@/domain';
import { isPlace, placeAtPosition, spendingByPlace } from '@/domain/places';
import { useTripStore } from '@/store/useTripStore';
import { useToast } from './ToastProvider';
import { Button } from './ui/button';
import { Input } from './ui/input';

let nextSearch = 0;
const cache = new Map<string, Place[]>();

async function findPlaces(query: string, signal: AbortSignal) {
  const cached = cache.get(query);
  if (cached) return cached;
  if (Date.now() < nextSearch) throw new Error('Vui lòng đợi một giây rồi tìm lại.');
  nextSearch = Date.now() + 1100;
  const params = new URLSearchParams({
    q: query, format: 'jsonv2', limit: '5', 'accept-language': 'vi',
  });
  const endpoint = import.meta.env.VITE_PLACE_SEARCH_URL || 'https://nominatim.openstreetmap.org/search';
  const response = await fetch(endpoint + '?' + params, { signal });
  if (!response.ok) throw new Error();
  const data: Record<string, string>[] = await response.json();
  const places = data.filter(p => p.osm_type && p.osm_id).map(p => ({
    id: p.osm_type + '/' + p.osm_id,
    name: p.display_name,
    lat: Number(p.lat),
    lon: Number(p.lon),
  })).filter(isPlace);
  cache.set(query, places);
  return places;
}

type PickProps = {
  trip: Trip;
  onPick: (place: Place) => void;
  onPending?: (pending: boolean) => void;
};

function QuickPick({ trip, onPick, onPending }: PickProps) {
  const [waiting, setWaiting] = useState(false);
  const [manual, setManual] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  function stop() {
    request.current?.abort();
    setWaiting(false);
    onPending?.(false);
  }

  function locate() {
    setError('');
    if (!navigator.geolocation || !window.isSecureContext) {
      setError('Thiết bị chưa hỗ trợ định vị trên trang này. Hãy tìm theo tên.');
      setManual(true);
      return;
    }
    const task = new AbortController();
    request.current = task;
    setWaiting(true);
    onPending?.(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (task.signal.aborted) return;
        stop();
        onPick(placeAtPosition(trip, coords));
      },
      reason => {
        if (task.signal.aborted) return;
        stop();
        setError(reason.code === 1
          ? 'Chưa được cấp quyền vị trí. Bạn có thể tìm theo tên.'
          : 'Không định vị được. Thử lại hoặc tìm theo tên.');
        setManual(true);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="min-w-0 flex-1 px-2"
          onClick={waiting ? stop : locate}>
          <LocateFixed size={18} />{waiting ? 'Đang định vị · Hủy' : 'Dùng vị trí hiện tại'}
        </Button>
        <Button type="button" variant="outline" className="size-11 p-0"
          aria-label={manual ? 'Đóng tìm kiếm' : 'Tìm hoặc chọn địa điểm'} aria-expanded={manual}
          onClick={() => { stop(); setError(''); setManual(!manual); }}>
          {manual ? <X /> : <Search />}
        </Button>
      </div>
      {error && <p role="alert" className="text-sm text-negative">{error}</p>}
      {manual && !waiting && <PlaceSearch trip={trip} onPick={onPick} />}
    </div>
  );
}

function PlaceSearch({ trip, onPick }: PickProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  async function search() {
    if (busy || !query.trim()) return;
    setBusy(true);
    setResults([]);
    setMessage('Đang tìm…');
    try {
      controller.current = new AbortController();
      const places = await findPlaces(query.trim(), controller.current.signal);
      setResults(places);
      setMessage(places.length ? '' : 'Không tìm thấy. Thử thêm tên quận hoặc thành phố.');
    } catch (error) {
      setMessage(error instanceof Error && error.message.startsWith('Vui lòng')
        ? error.message : 'Chưa tìm được địa điểm. Kiểm tra kết nối rồi thử lại.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input aria-label="Tên địa điểm" placeholder="Tên địa điểm, thành phố" className="h-11 min-w-0"
          value={query} maxLength={160} readOnly={busy}
          onChange={e => { setQuery(e.target.value); setResults([]); setMessage(''); }}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void search();
            }
          }} />
        <Button type="button" aria-label="Tìm địa điểm" disabled={busy || !query.trim()} onClick={search}>
          <Search size={18} />
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Tìm trên <a className="underline" target="_blank" rel="noreferrer" href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a></p>
      <p role="status" className="text-sm empty:hidden">{message}</p>
      {(query.trim() ? results : spendingByPlace(trip).map(row => row.place)).map(place => (
        <button type="button" key={place.id} onClick={() => onPick(place)}
          className="block min-h-11 w-full rounded-tile bg-surface-subtle p-3 text-left text-sm hover:bg-pastel-blue/40">
          {place.name}
        </button>
      ))}
    </div>
  );
}

function PlaceRow({ place, remove, rename }: {
  place: Place; remove: () => void; rename?: (name: string) => void;
}) {
  return (
    <div className="flex items-center gap-2 rounded-tile bg-pastel-blue/30 pl-3 text-sm">
      <MapPin className="shrink-0" size={16} />
      {rename ? (
        <input aria-label="Tên ghim" className="h-11 min-w-0 flex-1" maxLength={80}
          defaultValue={place.name} onFocus={e => e.target.select()}
          onBlur={e => {
            const name = e.target.value.trim() || place.name;
            e.target.value = name;
            if (name !== place.name) rename(name);
          }}
          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      ) : <span className="min-w-0 flex-1 truncate py-2">{place.name}</span>}
      <Button type="button" variant="ghost" className="size-11 p-0" aria-label={'Bỏ ' + place.name} onClick={remove}><X /></Button>
    </div>
  );
}

export function PlacePicker({ trip, value, onChange, onPending }: {
  trip: Trip; value?: Place; onChange: (place?: Place) => void;
  onPending: (pending: boolean) => void;
}) {
  if (isPlace(value)) {
    const fresh = value.id.startsWith('gps/') &&
      !spendingByPlace(trip).some(row => row.place.id === value.id);
    return <PlaceRow key={value.id} place={value} remove={() => onChange()}
      rename={fresh ? name => onChange({ ...value, name }) : undefined} />;
  }
  return <QuickPick trip={trip} onPick={onChange} onPending={onPending} />;
}

export function VisitEditor({ trip }: { trip: Trip }) {
  const { showToast } = useToast();
  const toggle = useTripStore(s => s.toggleVisit);
  const visits = trip.visitedPlaces ?? [];
  const [key, setKey] = useState(0);
  return (
    <section className="space-y-3">
      <QuickPick trip={trip} key={key} onPick={place => {
        if (visits.some(p => p.id === place.id)) {
          showToast('Đã lưu ' + place.name + ' trước đó.', 'success');
        } else {
          toggle(place);
        }
        setKey(k => k + 1);
      }} />
      {visits.filter(isPlace).map(place => (
        <PlaceRow key={place.id} place={place} remove={() => toggle(place)}
          rename={place.id.startsWith('gps/') && !trip.expenses.some(e => e.place?.id === place.id)
            ? name => useTripStore.getState().renameVisit(place.id, name) : undefined} />
      ))}
    </section>
  );
}
