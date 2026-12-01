'use client';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import Check from '@mui/icons-material/Check';
import EditOutlined from '@mui/icons-material/EditOutlined';
import LockOutlined from '@mui/icons-material/LockOutlined';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import Decimal from 'decimal.js';
import { useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { setHireDayAction } from '@/app/(app)/site-work/actions';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FormTextField } from '@/components/form/fields';
import { FormDialog } from '@/components/form/FormDialog';
import { MoneyText } from '@/components/MoneyText';
import { formatDate } from '@/lib/format';
import { canChangeDay } from '@/lib/machine-hire';
import { money } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import { hireDaySchema, type HireDayInput } from '@/lib/validation/machine-hire';
import type { DaySheet } from '@/server/services/machine-hire.service';

const SH = t.machineHires.sheet;
type Day = DaySheet['days'][number];

const monthStart = (month: string) => `${month}-01`;
const shiftMonth = (month: string, by: number): string => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
};
const monthLabel = (month: string) =>
  new Date(`${monthStart(month)}T00:00:00Z`).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
/** 0 = Monday. */
const weekdayOf = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
const daysIn = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/**
 * The day sheet of a rented machine: one box per day, ticked when the machine worked. A day that
 * is paid is locked; a supervisor can change only today and the 6 days before. A supervisor's
 * sheet has no money.
 */
export function HireDaySheet({ sheet, onChanged }: { sheet: DaySheet; onChanged?: () => void }) {
  const notify = useNotify();
  const [days, setDays] = useState<Day[]>(sheet.days);
  const [month, setMonth] = useState(sheet.today.slice(0, 7));
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<Day | null>(null);
  const isAdmin = sheet.windowFrom === null;
  const byDate = new Map(days.map((d) => [d.date, d]));

  const verdict = (date: string) =>
    canChangeDay({
      date,
      fromDate: sheet.fromDate,
      returnedOn: sheet.returnedOn,
      today: sheet.today,
      lockedThrough: sheet.lockedThrough,
      isAdmin,
    });

  const save = async (value: { date: string; worked: boolean; hours?: string; note?: string }) => {
    const res = await setHireDayAction({ hireId: sheet.hireId, ...value });
    if (!res.ok) return res;
    setDays((list) => {
      const rest = list.filter((d) => d.date !== value.date);
      return value.worked
        ? [
            ...rest,
            { date: value.date, hours: value.hours || null, note: value.note || null },
          ].sort((a, b) => a.date.localeCompare(b.date))
        : rest;
    });
    onChanged?.();
    return res;
  };

  const toggle = async (date: string) => {
    const existing = byDate.get(date);
    setBusy(date);
    const res = await save(existing ? { date, worked: false } : { date, worked: true });
    setBusy(null);
    if (!res.ok) notify.error(res.fieldErrors?.date?.[0] ?? res.error);
  };

  const count = days.length;
  const cost = sheet.money ? money(new Decimal(sheet.money.rate).times(count)) : null;
  const first = weekdayOf(monthStart(month));
  const cells: (string | null)[] = [
    ...Array.from({ length: first }, () => null),
    ...Array.from(
      { length: daysIn(month) },
      (_x, i) => `${month}-${String(i + 1).padStart(2, '0')}`,
    ),
  ];
  const listed = days.filter((d) => d.date.startsWith(month));
  const canBack = monthStart(month) > monthStart(sheet.fromDate.slice(0, 7));
  const canForward = shiftMonth(month, 1) <= sheet.today.slice(0, 7);

  return (
    <Box sx={{ display: 'grid', gap: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
        <Tooltip title={SH.prevMonth}>
          <span>
            <IconButton
              aria-label={SH.prevMonth}
              onClick={() => setMonth(shiftMonth(month, -1))}
              disabled={!canBack}
            >
              <ChevronLeft />
            </IconButton>
          </span>
        </Tooltip>
        <Typography variant="subtitle1" component="h3" sx={{ minWidth: 150, textAlign: 'center' }}>
          {monthLabel(month)}
        </Typography>
        <Tooltip title={SH.nextMonth}>
          <span>
            <IconButton
              aria-label={SH.nextMonth}
              onClick={() => setMonth(shiftMonth(month, 1))}
              disabled={!canForward}
            >
              <ChevronRight />
            </IconButton>
          </span>
        </Tooltip>
        <Box sx={{ ml: 'auto', textAlign: 'right' }}>
          <Typography sx={{ fontWeight: 500 }}>{SH.daysTicked(count)}</Typography>
          {cost ? (
            <Typography variant="body2" color="text.secondary">
              {SH.cost}: <MoneyText value={cost} />
            </Typography>
          ) : null}
        </Box>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
          gap: 0.75,
          maxWidth: 520,
        }}
      >
        {SH.weekdays.map((w) => (
          <Typography key={w} variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
            {w}
          </Typography>
        ))}
        {cells.map((date, i) => {
          if (!date) return <Box key={`blank-${i}`} />;
          const ticked = byDate.has(date);
          const v = verdict(date);
          const locked = !v.ok && v.reason === 'locked';
          const label = ticked ? `${SH.worked(formatDate(date))}` : formatDate(date);
          return (
            <ButtonBase
              key={date}
              disabled={!v.ok || busy === date}
              onClick={() => void toggle(date)}
              aria-pressed={ticked}
              aria-label={label}
              sx={{
                aspectRatio: '1',
                minHeight: 44,
                borderRadius: 1,
                border: 1,
                borderColor: ticked ? 'primary.main' : 'divider',
                bgcolor: ticked ? 'primary.main' : 'background.paper',
                color: ticked ? 'primary.contrastText' : 'text.primary',
                opacity: v.ok || ticked ? 1 : 0.45,
                flexDirection: 'column',
                outlineOffset: 2,
                outline: date === sheet.today ? 2 : 0,
                outlineStyle: 'solid',
                outlineColor: 'primary.light',
                '&.Mui-disabled': { pointerEvents: 'auto' },
              }}
            >
              <Typography component="span" variant="body2" sx={{ fontWeight: 600, lineHeight: 1 }}>
                {Number(date.slice(8))}
              </Typography>
              {locked && ticked ? (
                <LockOutlined sx={{ fontSize: 14 }} />
              ) : ticked ? (
                <Check sx={{ fontSize: 14 }} />
              ) : null}
            </ButtonBase>
          );
        })}
      </Box>
      {sheet.lockedThrough ? (
        <Typography variant="body2" color="text.secondary">
          <LockOutlined sx={{ fontSize: 14, verticalAlign: 'text-bottom', mr: 0.5 }} />
          {SH.paidUpTo(formatDate(sheet.lockedThrough))}
        </Typography>
      ) : null}
      {!isAdmin ? (
        <Typography variant="body2" color="text.secondary">
          {SH.tooOld}
        </Typography>
      ) : null}

      {listed.length ? (
        <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: 0.5 }}>
          {listed.map((d) => {
            const v = verdict(d.date);
            return (
              <Box
                component="li"
                key={d.date}
                sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: 36 }}
              >
                <Typography sx={{ fontWeight: 500, minWidth: 90 }}>{formatDate(d.date)}</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ flex: 1, minWidth: 0 }}>
                  {[d.hours ? `${d.hours} h` : null, d.note].filter(Boolean).join(' · ')}
                </Typography>
                {v.ok ? (
                  <Tooltip title={SH.editDay(formatDate(d.date))}>
                    <IconButton
                      size="small"
                      aria-label={SH.editDay(formatDate(d.date))}
                      onClick={() => setEditing(d)}
                    >
                      <EditOutlined fontSize="small" />
                    </IconButton>
                  </Tooltip>
                ) : !v.ok && v.reason === 'locked' ? (
                  <Tooltip title={SH.locked}>
                    <LockOutlined fontSize="small" color="disabled" aria-label={SH.locked} />
                  </Tooltip>
                ) : null}
              </Box>
            );
          })}
        </Box>
      ) : null}

      {editing ? (
        <DayDetailDialog
          hireId={sheet.hireId}
          day={editing}
          onClose={() => setEditing(null)}
          onSave={save}
        />
      ) : null}
    </Box>
  );
}

function DayDetailDialog({
  hireId,
  day,
  onClose,
  onSave,
}: {
  hireId: string;
  day: Day;
  onClose: () => void;
  onSave: (v: {
    date: string;
    worked: boolean;
    hours?: string;
    note?: string;
  }) => Promise<
    { ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string[]> }
  >;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<HireDayInput>({
    resolver: zodResolver(hireDaySchema) as unknown as Resolver<HireDayInput>,
    defaultValues: {
      hireId,
      date: day.date,
      worked: true,
      hours: day.hours ?? '',
      note: day.note ?? '',
    },
  });
  const onSubmit = form.handleSubmit(async (v) => {
    setError(null);
    const res = await onSave({
      date: day.date,
      worked: true,
      hours: v.hours ?? '',
      note: v.note ?? '',
    });
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(SH.saved);
    onClose();
  });
  return (
    <FormDialog
      open
      title={SH.editDay(formatDate(day.date))}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={SH.editSave}
      error={error}
    >
      <FormTextField
        control={form.control}
        name="hours"
        label={SH.hours}
        placeholder={SH.hoursPh}
        inputMode="decimal"
      />
      <FormTextField control={form.control} name="note" label={SH.note} />
    </FormDialog>
  );
}
