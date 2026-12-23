import { useEffect, useState } from 'react';
import type { Expense } from '@/domain';
import { placeAtPosition } from '@/domain/places';
import { selectActiveTrip, useTripStore } from '@/store/useTripStore';

export function useBillLocationPermission() {
  const [granted, setGranted] = useState(false);
  useEffect(() => {
    if (!window.isSecureContext || !navigator.geolocation) return;
    let disposed = false;
    let status: PermissionStatus | undefined;
    const refresh = () => setGranted(status?.state === 'granted');

    async function init() {
      const permission = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => undefined);
      if (disposed) return;
      status = permission;
      status?.addEventListener('change', refresh);
      if (status && status.state !== 'prompt') {
        refresh();
        return;
      }
      // Browsers request access through a one-shot read. Discard the initial position.
      navigator.geolocation.getCurrentPosition(
        () => { if (!disposed) setGranted(true); },
        () => { if (!disposed) refresh(); },
        { maximumAge: Infinity, timeout: 10000 },
      );
    }
    void init();
    return () => {
      disposed = true;
      status?.removeEventListener('change', refresh);
    };
  }, []);
  return granted;
}

// The bill is already persisted. A delayed fix must never overwrite a newer edit.
export function locateSavedBill(tripId: string, bill: Expense) {
  if (!navigator.geolocation || bill.place) return;
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    const state = useTripStore.getState();
    const trip = selectActiveTrip(state);
    if (trip?.id !== tripId || !trip.expenses.includes(bill)) return;
    state.updateExpense({ ...bill, place: placeAtPosition(trip, coords) });
  }, () => {
    // Permission loss or a timeout leaves the saved bill untagged.
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 });
}
