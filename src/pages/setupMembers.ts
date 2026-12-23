import { normalizeMemberNameKey, type Trip } from '@/domain';

export function getRecentGroups(trips: Record<string, Trip>) {
  const groups = [];
  const seen = new Set<string>();
  const names = new Map<string, string>();
  const archived = Object.values(trips)
    .filter(trip => trip.archivedAt !== null)
    .sort((a, b) => b.archivedAt! - a.archivedAt!);

  for (const trip of archived) {
    const members = trip.members.map(m => m.name);
    if (!members.length) continue;
    const keys = members.map(normalizeMemberNameKey);
    for (const [i, key] of keys.entries()) {
      if (!names.has(key)) names.set(key, members[i]);
    }
    const host = trip.members.find(m => m.id === trip.hostId)?.name ?? members[0];
    const signature = JSON.stringify([normalizeMemberNameKey(host), keys.sort()]);
    if (seen.has(signature)) continue;
    seen.add(signature);
    groups.push({ id: trip.id, name: trip.name, members, host });
  }
  return { groups: groups.slice(0, 5), names: Array.from(names.values()) };
}

export function splitNames(value: string) {
  return value.split(/[,;\n\r\t]+/).map(name => name.trim()).filter(Boolean);
}
