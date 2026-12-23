import { amountInputProps } from '@/components/ui/amountInput';
import { ChevronDown, CloudDownload, Crown, History, ImagePlus, Plus, Users, Wallet, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  formatDateDDMMYYYY,
  formatEntryVnd,
  normalizeMemberNameKey,
  normalizeVietnameseSearch,
  parseStrictDateDDMMYYYY,
} from '@/domain';
import { useToast } from '@/components/ToastProvider';
import { Button, ButtonPrimitive } from '@/components/ui/button';
import { DateInput } from '@/components/ui/date-input';
import { getRecentGroups, splitNames } from './setupMembers';
import { Input, InputField } from '@/components/ui/input';
import { compressCoverToJpeg16x9 } from '@/lib/coverImage';
import { cn } from '@/lib/utils';
import { useTripStore } from '@/store/useTripStore';

export function SetupPage() {
  const navigate = useNavigate();
  const createTrip = useTripStore((s) => s.createTrip);
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState('');
  const trips = useTripStore(s => s.appData.trips);
  const recent = useMemo(() => getRecentGroups(trips), [trips]);
  const [reusedGroup, setReusedGroup] = useState(false);
  const [members, setMembers] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [host, setHost] = useState('');
  const [memberError, setMemberError] = useState('');
  const memberInput = useRef<HTMLInputElement>(null);
  const [customize, setCustomize] = useState(false);
  const today = formatDateDDMMYYYY(Date.now());
  const [startDateStr, setStartDateStr] = useState(today);
  const [contributionRaw, setContributionRaw] = useState('');
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [compressingCover, setCompressingCover] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const duplicateDraft = members.some(person =>
    normalizeMemberNameKey(person) === normalizeMemberNameKey(draft)
  );
  const parsedMembers = duplicateDraft ? members : [...members, ...splitNames(draft)];
  const safeHostIndex = Math.max(0, parsedMembers.indexOf(host));
  const selected = new Set(members.map(normalizeMemberNameKey));
  const query = normalizeVietnameseSearch(draft);
  const suggestions = query ? recent.names.filter(person =>
    !selected.has(normalizeMemberNameKey(person)) &&
    normalizeVietnameseSearch(person).startsWith(query)
  ).slice(0, 4) : [];

  function addNames(value: string, remainder = '') {
    const next = [...members];
    const keys = new Set(selected);
    const duplicates: string[] = [];
    for (const person of splitNames(value)) {
      const key = normalizeMemberNameKey(person);
      if (keys.has(key)) duplicates.push(person);
      else {
        keys.add(key);
        next.push(person);
      }
    }
    setMemberError(duplicates.length ? 'Đã có trong nhóm: ' + duplicates.join(', ') : '');
    setReusedGroup(false);
    setMembers(next);
    setDraft(remainder);
  }

  function removeMember(person: string) {
    setReusedGroup(false);
    setMembers(members.filter(m => m !== person));
    if (host === person) setHost('');
    setMemberError('');
  }

  function changeDraft(value: string) {
    setMemberError('');
    const parts = value.split(/[,;\n\r\t]/);
    if (parts.length === 1) setDraft(value);
    else {
      const remainder = parts.pop()!.trimStart();
      addNames(parts.join(','), remainder);
    }
  }

  function finishMember() {
    if (draft.trim() && !duplicateDraft) addNames(draft);
  }

  const contributionAmount = Number(contributionRaw);

  const expectedTotalFund =
    parsedMembers.length > 0 && contributionAmount > 0
      ? parsedMembers.length * contributionAmount
      : 0;

  const handleCoverPick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setCompressingCover(true);
    try {
      const { dataUrl } = await compressCoverToJpeg16x9(file);
      setCoverPreview(dataUrl);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể xử lý ảnh bìa.',
        'error',
      );
    } finally {
      setCompressingCover(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!parsedMembers.length || duplicateDraft) {
      setMemberError(parsedMembers.length ? 'Tên đã có trong nhóm. Hãy nhập tên khác.' : 'Thêm ít nhất một người.');
      memberInput.current?.focus();
      return;
    }

    let startDate: number | null = null;
    if (startDateStr.trim() !== '') {
      startDate = parseStrictDateDDMMYYYY(startDateStr);
      if (startDate === null) {
        setCustomize(true);
        setError('Ngày bắt đầu không hợp lệ (định dạng DD/MM/YYYY).');
        return;
      }
    }

    setSubmitting(true);
    try {
      await createTrip(
        {
          name,
          memberNames: parsedMembers,
          hostIndex: safeHostIndex,
          startDate,
          contributionPerPerson: contributionAmount,
        },
        coverPreview,
      );
      showToast('Đã tạo chuyến đi mới!', 'success');
      navigate('/', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể tạo chuyến đi.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto min-h-dvh max-w-app px-4 pt-4 pb-6">
      <header className="mb-4 flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-tile border-2 border-border bg-pastel-mint text-pastel-ink shadow-surface">
          <Wallet aria-hidden="true" size={22} />
        </span>
        <h1 className="text-xl font-extrabold tracking-tight">Tạo quỹ chuyến đi mới</h1>
      </header>

      <form onSubmit={handleSubmit} onChange={() => setError(null)} className="space-y-3">
        <div className="space-y-4 rounded-card border-[3px] border-border bg-card p-4 shadow-card">
          <InputField
            label="Tên chuyến"
            id="trip-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ví dụ: Đà Lạt 3N2Đ"
            required
          />
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="trip-members" className="text-sm font-semibold">
                Thành viên{parsedMembers.length > 0 && ' (' + parsedMembers.length + ')'}
              </label>
              {members.length > 0 && (
                <span className="text-xs text-muted-foreground">Chạm tên để đổi chủ xị</span>
              )}
            </div>

            {parsedMembers.length === 0 && recent.groups.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">Dùng lại nhóm gần đây</p>
                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Nhóm gần đây">
                  {recent.groups.map(group => (
                    <button key={group.id} type="button" title={group.members.join(', ')}
                      className="flex min-h-11 max-w-60 shrink-0 items-center gap-2 rounded-tile border-2 border-border bg-pastel-blue px-3 text-xs font-bold text-pastel-ink shadow-surface"
                      onClick={() => {
                        setReusedGroup(true);
                        setMembers(group.members);
                        setHost(group.host);
                        setDraft('');
                        setMemberError('');
                      }}>
                      <Users size={16} className="shrink-0" />
                      <span className="truncate">{group.name}</span>
                      <span className="shrink-0">· {group.members.length} người</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {reusedGroup && !draft && (
              <button type="button" className="flex min-h-11 items-center gap-2 text-xs font-semibold text-primary"
                onClick={() => { setMembers([]); setHost(''); setReusedGroup(false); }}>
                <Users size={16} /> Chọn lại nhóm
              </button>
            )}
            {members.length > 0 && (
              <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">
                {members.map((person, index) => (
                  <div key={person} className={cn(
                    'inline-flex max-w-full items-center rounded-full border-2 border-border text-xs font-bold',
                    index === safeHostIndex ? 'bg-pastel-peach text-pastel-ink' : 'bg-surface-subtle',
                  )}>
                    <button type="button" onClick={() => setHost(person)} aria-pressed={index === safeHostIndex}
                      aria-label={'Chủ xị ' + person} className="flex min-h-10 min-w-11 items-center justify-center gap-1 pl-3">
                      {index === safeHostIndex && <Crown size={15} className="shrink-0" />}
                      <span className="truncate">{person}</span>
                    </button>
                    <button type="button" aria-label={'Bỏ ' + person} onClick={() => removeMember(person)}
                      className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-negative-soft">
                      <X size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <Input id="trip-members" ref={memberInput} autoComplete="off" enterKeyHint="next"
                placeholder={members.length ? 'Thêm người' : 'An, Bình, Chi… hoặc dán danh sách'}
                value={draft} onChange={e => changeDraft(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (draft.trim()) addNames(draft);
                    else document.getElementById('trip-contribution')?.focus();
                  }
                }}
                onPaste={e => {
                  const text = e.clipboardData.getData('text');
                  if (!/[,;\n\r\t]/.test(text)) return;
                  e.preventDefault();
                  const field = e.currentTarget;
                  addNames(draft.slice(0, field.selectionStart ?? 0) + text + draft.slice(field.selectionEnd ?? draft.length));
                }} />
              {draft.trim() && (
                <Button type="button" className="size-11 p-0" aria-label="Thêm tên"
                  onClick={() => { addNames(draft); memberInput.current?.focus(); }}>
                  <Plus size={18} />
                </Button>
              )}
            </div>
            {memberError && <p role="alert" className="text-xs text-negative">{memberError}</p>}
            {suggestions.length > 0 && (
              <div className="no-scrollbar flex gap-2 overflow-x-auto">
                {suggestions.map(person => (
                  <button type="button" key={person} onClick={() => addNames(person)}
                    className="min-h-11 shrink-0 rounded-full border-2 border-border bg-surface-subtle px-3 text-xs font-semibold">
                    + {person}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <InputField
              label="Mức đóng mỗi người (VNĐ)"
              id="trip-contribution"
              {...amountInputProps(contributionRaw, setContributionRaw)}
              onFocus={finishMember}
              placeholder="Ví dụ: 1,000,000"
              required
              className="font-semibold tabular-nums"
            />
            <div className="mt-2 grid grid-cols-4 gap-2">
              {[200000, 500000, 1000000, 2000000].map(value => (
                <button key={value} type="button" aria-pressed={value === contributionAmount}
                  onClick={() => { finishMember(); setContributionRaw(String(value)); setError(null); }}
                  className="min-h-11 rounded-tile border-2 border-border bg-surface-subtle text-xs font-bold aria-pressed:bg-pastel-mint aria-pressed:text-pastel-ink">
                  {value < 1000000 ? value / 1000 + 'k' : value / 1000000 + 'tr'}
                </button>
              ))}
            </div>
          </div>
          <button type="button" aria-expanded={customize} onClick={() => setCustomize(!customize)}
            className="flex min-h-11 w-full items-center justify-between gap-2 border-t border-border-subtle pt-2 text-xs font-semibold">
            <span className="flex items-center gap-2"><ImagePlus size={17} />Ngày đi & ảnh bìa</span>
            <span className="flex items-center gap-1 text-muted-foreground">
              {startDateStr === today ? 'Hôm nay' : startDateStr || 'Chưa chọn'}
              <ChevronDown size={16} className={customize ? 'rotate-180' : ''} />
            </span>
          </button>
          {customize && (
            <div className="space-y-3">
              <label htmlFor="trip-start-date" className="block text-sm font-semibold">Ngày bắt đầu</label>
              <DateInput
                id="trip-start-date"
                value={startDateStr}
                onChange={setStartDateStr}
                placeholder="DD/MM/YYYY (tùy chọn)"
              />
              {/* Cover 16:9 */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-bold">Ảnh bìa (tùy chọn, 16:9)</span>
                  {coverPreview && (
                    <ButtonPrimitive
                      type="button"
                      onClick={() => setCoverPreview(null)}
                      className="rounded-full px-1 text-xs font-bold text-negative outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                    >
                      Gỡ ảnh
                    </ButtonPrimitive>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCoverPick}
                  className="hidden"
                />
                <ButtonPrimitive
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={compressingCover}
                  className="relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden rounded-media border-2 border-dashed border-border bg-pastel-blue/25 text-foreground outline-none transition-colors hover:bg-pastel-blue/45 focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  {coverPreview ? (
                    <img
                      src={coverPreview}
                      alt="Ảnh bìa chuyến đi"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <>
                      <ImagePlus aria-hidden="true" size={28} />
                      <span className="mt-1.5 text-xs font-semibold">
                        {compressingCover ? 'Đang nén ảnh...' : 'Chọn ảnh bìa 16:9'}
                      </span>
                    </>
                  )}
                </ButtonPrimitive>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-tile border-2 border-border bg-negative-soft px-4 py-3 text-sm font-bold text-negative shadow-surface"
          >
            {error}
          </div>
        )}

        <div className="sticky bottom-0 z-10 -mx-4 space-y-2 bg-background px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {expectedTotalFund > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-1 text-sm font-bold" aria-live="polite">
              <span>Tổng quỹ dự kiến:</span>
              <span className="tabular-nums text-primary">{formatEntryVnd(expectedTotalFund)}</span>
            </div>
          )}
          <Button
            type="submit"
            size="lg"
            disabled={submitting || compressingCover}
            className="w-full"
          >
            {submitting ? 'ĐANG KHỞI TẠO...' : 'BẮT ĐẦU NGAY'}
          </Button>
        </div>
      </form>

      <div className="mt-2 flex items-center justify-center gap-2 text-xs font-semibold text-muted-foreground">
        <Link to="/history" className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 py-1 outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">
          <History aria-hidden="true" size={18} />
          <span>Lịch sử chuyến đi</span>
        </Link>
        <span aria-hidden="true">·</span>
        <Link to="/restore" className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 py-1 outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">
          <CloudDownload aria-hidden="true" size={18} />
          <span>Khôi phục dữ liệu</span>
        </Link>
      </div>
    </div>
  );
}
