import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it } from 'vitest';
import { cloneDefaultCategories, createTripRecord, formatDateDDMMYYYY } from '@/domain';
import { SetupPage } from '@/pages/SetupPage';
import { getRecentGroups } from '@/pages/setupMembers';
import { selectActiveTrip, useTripStore } from '@/store/useTripStore';

const old = createTripRecord({
  name: 'Đà Lạt', memberNames: ['An', 'Bình', 'Chi'], hostIndex: 1,
  startDate: 1, contributionPerPerson: 50000,
});
old.archivedAt = 10;
old.members[2].active = false;
old.visitedPlaces = [{ id: 'old', name: 'Chợ', lat: 10, lon: 108 }];
old.expenses.push({
  id: 'bill', date: 3, categoryId: 'food', amount: 20000,
  splitBetween: [old.hostId], description: 'Ăn', place: old.visitedPlaces[0],
});

beforeEach(() => {
  useTripStore.setState({
    appData: { schemaVersion: 1, activeTripId: null, trips: { [old.id]: old }, categories: cloneDefaultCategories() },
    hasHydrated: true,
  });
});

it('deduplicates reordered groups by host and keeps the most recent one', () => {
  const recent = getRecentGroups({
    old, next: { ...old, name: 'Huế', archivedAt: 20, members: [...old.members].reverse() },
    active: { ...old, archivedAt: null, hostId: old.members[0].id },
  });
  expect(recent.groups.map(g => g.name)).toEqual(['Huế']);
  expect(recent.names).toHaveLength(3);
});

it('reuses names and host only, with new contributions and today as the default', async () => {
  const user = userEvent.setup();
  render(<MemoryRouter><SetupPage /></MemoryRouter>);
  await user.type(screen.getByLabelText(/Tên chuyến/), 'Huế');
  await user.click(screen.getByRole('button', { name: /Đà Lạt/ }));
  expect(screen.getByLabelText('Chủ xị Bình')).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByLabelText(/Mức đóng/)).toHaveValue('');
  await user.click(screen.getByLabelText('Bỏ An'));
  await user.click(screen.getByRole('button', { name: '500k' }));
  expect(screen.getByText(/1,000,000/)).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'BẮT ĐẦU NGAY' }));
  await waitFor(() => expect(selectActiveTrip(useTripStore.getState())).toBeTruthy());
  const trip = selectActiveTrip(useTripStore.getState())!;
  expect(trip.members.map(m => m.name)).toEqual(['Bình', 'Chi']);
  expect(trip.members.every(m => m.active)).toBe(true);
  expect(trip.hostId).toBe(trip.members[0].id);
  expect(trip.hostId).not.toBe(old.hostId);
  expect(trip.expenses).toEqual([]);
  expect(trip.visitedPlaces).toBeUndefined();
  expect(trip.fundEntries.map(e => e.amount)).toEqual([500000, 500000]);
  expect(formatDateDDMMYYYY(trip.startDate!)).toBe(formatDateDDMMYYYY(Date.now()));
  expect(useTripStore.getState().appData.trips[old.id]).toEqual(old);
});

it('supports pasted lists, Enter, accent-insensitive suggestions and host changes', async () => {
  const user = userEvent.setup();
  render(<MemoryRouter><SetupPage /></MemoryRouter>);
  const input = screen.getByLabelText(/Thành viên/);
  await user.click(input);
  await user.paste('An\nChi, Dũng; AN');
  expect(screen.getAllByLabelText(/^Chủ xị /)).toHaveLength(3);
  expect(screen.getByRole('alert')).toHaveTextContent('AN');
  await user.type(input, 'bin');
  await user.click(screen.getByRole('button', { name: '+ Bình' }));
  await user.type(input, 'Hà{Enter}');
  await user.click(screen.getByLabelText('Chủ xị Hà'));
  await user.click(screen.getByLabelText('Bỏ Bình'));
  expect(screen.getByLabelText('Chủ xị Hà')).toHaveAttribute('aria-pressed', 'true');
  await user.click(screen.getByLabelText('Bỏ Hà'));
  expect(screen.getByLabelText('Chủ xị An')).toHaveAttribute('aria-pressed', 'true');
});
