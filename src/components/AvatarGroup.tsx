import {
  AvatarGroup as AnimatedAvatarGroup,
  AvatarGroupTooltip,
  AvatarGroupTooltipArrow,
} from '@animate-ui/react/primitives/avatar-group';
import { Crown } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { MemberSummary } from '@/domain';
import { cn } from '@/lib/utils';

const colors = ['bg-rose-600', 'bg-amber-700', 'bg-emerald-700', 'bg-sky-700', 'bg-violet-600'];
const avatar = 'relative flex size-10 items-center justify-center rounded-full border-3 border-background text-xs font-bold text-white outline-none select-none focus-visible:ring-2 focus-visible:ring-ring';

function NameTooltip({ name }: { name: string }) {
  return (
    <AvatarGroupTooltip className="avatar-name-tooltip z-50 max-w-[85vw] rounded-md bg-foreground px-3 py-1.5 text-xs text-background shadow-sm">
      <AvatarGroupTooltipArrow className="size-2.5 fill-foreground" />
      <p className="wrap-anywhere">{name}</p>
    </AvatarGroupTooltip>
  );
}

export function AvatarGroup({ members }: { members: MemberSummary[] }) {
  const ordered = [...members].sort((a, b) => Number(b.isHost) - Number(a.isHost));
  const visible = ordered.slice(0, ordered.length > 5 ? 4 : 5);
  const initials = visible.map(member => member.name.trim().split(/\s+/).slice(-2)
    .map(word => Array.from(word)[0]).join('').toLocaleUpperCase('vi'));
  const remaining = ordered.length - visible.length;

  const avatars = visible.map((member, index) => {
    const initial = initials[index];
    const duplicate = initials.some((value, i) => i !== index && value === initial);
    const label = duplicate && initial.length === 1
      ? Array.from(member.name.trim()).slice(0, 2).join('')
      : initial;
    return (
      <Link key={member.memberId} className={cn(avatar, colors[index], !member.active && 'grayscale')}
        to={`/members?member=${encodeURIComponent(member.memberId)}`}
        aria-label={member.name} aria-description={member.isHost ? 'Chủ xị' : undefined}>
        {label}
        {member.isHost && (
          <span className="absolute -top-1.5 -left-1 rounded-full border border-border bg-amber-200 p-0.5 text-pastel-ink">
            <Crown size={11} aria-hidden="true" />
          </span>
        )}
        <NameTooltip name={member.isHost ? `${member.name} · Chủ xị` : member.name} />
      </Link>
    );
  });

  if (remaining > 0) {
    avatars.push(
      <Link key="overflow" to="/members" aria-label={`Xem thêm ${remaining} thành viên`}
        className={cn(avatar, 'bg-violet-600')}>
        +{remaining}
        <NameTooltip name={`Xem tất cả ${members.length} thành viên`} />
      </Link>,
    );
  }

  return (
    <AnimatedAvatarGroup role="region" aria-label="Thành viên chuyến đi"
      className="h-11 shrink-0 -space-x-3" invertOverlap sideOffset={18}>
      {avatars}
    </AnimatedAvatarGroup>
  );
}
