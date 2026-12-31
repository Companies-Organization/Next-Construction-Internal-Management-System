'use client';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import DoneAll from '@mui/icons-material/DoneAll';
import LockOutlined from '@mui/icons-material/LockOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import IconButton from '@mui/material/IconButton';
import Skeleton from '@mui/material/Skeleton';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs from 'dayjs';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { EmptyState } from '@/components/feedback/EmptyState';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { PersonAvatar } from '@/components/PersonAvatar';
import {
  ATTENDANCE_STATUSES,
  checkDay,
  computeDay,
  DEFAULT_BREAK_MINUTES,
  DEFAULT_CHECK_IN,
  DEFAULT_CHECK_OUT,
  DEFAULT_HALF_DAY_OUT,
  formatMinutes,
  type AttendanceStatus,
} from '@/lib/attendance';
import { DATE_FORMAT } from '@/lib/format';
import { t } from '@/lib/strings/en';
import { getAttendanceSheetAction, saveAttendanceAction } from '@/app/(app)/attendance/actions';
import type { SheetRow } from '@/server/services/workforce.service';

const W = t.workforce;
const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });

interface Mark {
  status: AttendanceStatus | null;
  checkIn: string;
  checkOut: string;
  breakMinutes: number;
  notes: string;
}

const toMark = (r: SheetRow): Mark =>
  r.attendance
    ? {
        status: r.attendance.status,
        checkIn: r.attendance.checkIn ?? '',
        checkOut: r.attendance.checkOut ?? '',
        breakMinutes: r.attendance.breakMinutes,
        notes: r.attendance.notes ?? '',
      }
    : { status: null, checkIn: '', checkOut: '', breakMinutes: DEFAULT_BREAK_MINUTES, notes: '' };

const STATUS_COLOR: Record<AttendanceStatus, 'success' | 'warning' | 'error' | 'info'> = {
  PRESENT: 'success',
  HALF_DAY: 'warning',
  ABSENT: 'error',
  LEAVE: 'info',
};

/** One site's attendance for one day. Phone-first: big status buttons, time pickers, one Save. */
export function AttendanceSheet({
  siteId,
  initialDate,
  onSaved,
}: {
  siteId: string;
  initialDate?: string;
  onSaved?: () => void;
}) {
  const notify = useNotify();
  const confirm = useConfirm();
  const [date, setDate] = useState(initialDate ?? todayIso());
  const [rows, setRows] = useState<SheetRow[] | null>(null);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [initial, setInitial] = useState<Record<string, Mark>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);
  const isPast = date < todayIso();
  const isFuture = date > todayIso();

  const apply = useCallback((data: SheetRow[]) => {
    const m = Object.fromEntries(data.map((r) => [r.employeeId, toMark(r)]));
    setRows(data);
    setMarks(m);
    setInitial(m);
    setErrors({});
  }, []);

  useEffect(() => {
    let live = true;
    getAttendanceSheetAction({ siteId, date }).then((res) => {
      if (!live) return;
      if (res.ok) {
        setLoadError(null);
        apply(res.data);
      } else setLoadError(res.error);
    });
    return () => {
      live = false;
    };
  }, [siteId, date, reload, apply]);

  const dirty = useMemo(() => JSON.stringify(marks) !== JSON.stringify(initial), [marks, initial]);
  const counts = useMemo(() => {
    const c = { PRESENT: 0, HALF_DAY: 0, ABSENT: 0, LEAVE: 0, none: 0 };
    for (const m of Object.values(marks)) {
      if (m.status) c[m.status]++;
      else c.none++;
    }
    return c;
  }, [marks]);

  const update = (id: string, patch: Partial<Mark>) =>
    setMarks((all) => ({ ...all, [id]: { ...all[id]!, ...patch } }));

  const setStatus = (id: string, status: AttendanceStatus | null) => {
    const m = marks[id]!;
    if (status === 'PRESENT' && !m.checkIn) {
      update(id, {
        status,
        checkIn: DEFAULT_CHECK_IN,
        checkOut: isPast ? DEFAULT_CHECK_OUT : '',
        breakMinutes: DEFAULT_BREAK_MINUTES,
      });
    } else if (status === 'HALF_DAY' && m.status !== 'HALF_DAY') {
      update(id, {
        status,
        checkIn: m.checkIn || DEFAULT_CHECK_IN,
        checkOut: isPast || m.checkOut ? DEFAULT_HALF_DAY_OUT : '',
        breakMinutes: 0,
      });
    } else {
      update(id, { status });
    }
  };

  const markAllPresent = () => {
    const locked = new Set(rows?.filter((r) => r.paidIn).map((r) => r.employeeId));
    setMarks((all) =>
      Object.fromEntries(
        Object.entries(all).map(([id, m]) => [
          id,
          m.status || locked.has(id)
            ? m
            : {
                ...m,
                status: 'PRESENT',
                checkIn: DEFAULT_CHECK_IN,
                checkOut: DEFAULT_CHECK_OUT,
                breakMinutes: DEFAULT_BREAK_MINUTES,
              },
        ]),
      ),
    );
  };

  const save = async () => {
    if (!rows) return;
    setSaving(true);
    setErrors({});
    const payload = rows.map((r) => {
      const m = marks[r.employeeId]!;
      return {
        employeeId: r.employeeId,
        status: m.status,
        checkIn: m.checkIn,
        checkOut: m.checkOut,
        breakMinutes: m.breakMinutes,
        notes: m.notes,
      };
    });
    const res = await saveAttendanceAction({ siteId, date, rows: payload });
    setSaving(false);
    if (!res.ok) {
      const byRow: Record<string, string> = {};
      for (const [key, msgs] of Object.entries(res.fieldErrors ?? {})) {
        const match = /^rows\.(\d+)\./.exec(key);
        const row = match ? rows[Number(match[1])] : undefined;
        if (row && msgs[0])
          byRow[row.employeeId] = byRow[row.employeeId]
            ? `${byRow[row.employeeId]} · ${msgs[0]}`
            : msgs[0];
      }
      setErrors(byRow);
      notify.error(Object.keys(byRow).length ? t.common.fixHighlighted : res.error);
      return;
    }
    notify.success(W.sheet.saved(res.data));
    setReload((k) => k + 1);
    onSaved?.();
  };

  const goTo = async (d: string) => {
    if (dirty) {
      const ok = await confirm({
        title: W.sheet.leaveTitle,
        body: W.sheet.leaveBody,
        confirmLabel: W.sheet.leave,
        destructive: true,
      });
      if (!ok) return;
    }
    setRows(null);
    setDate(d);
  };

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Card sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
        <Tooltip title={W.sheet.prev}>
          <IconButton
            onClick={() => void goTo(dayjs(date).subtract(1, 'day').format('YYYY-MM-DD'))}
            aria-label={W.sheet.prev}
            sx={{ border: 1, borderColor: 'divider' }}
          >
            <ChevronLeft />
          </IconButton>
        </Tooltip>
        <DatePicker
          value={dayjs(date)}
          onChange={(v) => v && v.isValid() && void goTo(v.format('YYYY-MM-DD'))}
          format={DATE_FORMAT}
          maxDate={dayjs(todayIso())}
          slotProps={{
            textField: { sx: { width: 170 }, inputProps: { 'aria-label': W.sheet.date } },
          }}
        />
        <Tooltip title={W.sheet.next}>
          <span>
            <IconButton
              onClick={() => void goTo(dayjs(date).add(1, 'day').format('YYYY-MM-DD'))}
              disabled={date >= todayIso()}
              aria-label={W.sheet.next}
              sx={{ border: 1, borderColor: 'divider' }}
            >
              <ChevronRight />
            </IconButton>
          </span>
        </Tooltip>
        {date !== todayIso() ? (
          <Button onClick={() => void goTo(todayIso())}>{W.sheet.today}</Button>
        ) : null}
        <Box sx={{ flex: 1 }} />
        <Tooltip title={W.sheet.markAllHint(DEFAULT_CHECK_IN, DEFAULT_CHECK_OUT)}>
          <span>
            <Button
              variant="outlined"
              startIcon={<DoneAll />}
              onClick={markAllPresent}
              disabled={!rows?.length || isFuture}
            >
              {W.sheet.markAll}
            </Button>
          </span>
        </Tooltip>
      </Card>

      {loadError ? <Alert severity="error">{loadError}</Alert> : null}
      {isFuture ? <Alert severity="info">{W.sheet.futureDate}</Alert> : null}

      {!rows ? (
        <Card sx={{ p: 2, display: 'grid', gap: 1.5 }}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} variant="rounded" height={64} />
          ))}
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState title={W.sheet.empty} body={W.sheet.assignFirst} />
        </Card>
      ) : (
        <Card>
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {rows.map((r) => {
              const m = marks[r.employeeId]!;
              const working = m.status === 'PRESENT' || m.status === 'HALF_DAY';
              const day = {
                status: m.status ?? 'ABSENT',
                checkIn: m.checkIn || null,
                checkOut: m.checkOut || null,
                breakMinutes: m.breakMinutes,
              };
              const calc = working ? computeDay(day) : null;
              const localErr = m.status ? Object.values(checkDay(day, isPast))[0] : undefined;
              const err = errors[r.employeeId] ?? localErr;
              const locked = !!r.paidIn;
              return (
                <Box
                  component="li"
                  key={r.employeeId}
                  sx={{
                    px: 2,
                    py: 1.75,
                    borderBottom: 1,
                    borderColor: 'divider',
                    '&:last-of-type': { borderBottom: 0 },
                    display: 'grid',
                    gap: 1.25,
                    gridTemplateColumns: {
                      xs: '1fr',
                      lg: 'minmax(200px, 1.2fr) auto minmax(320px, 1.6fr)',
                    },
                    alignItems: 'center',
                    bgcolor: err ? 'error.lighter' : undefined,
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
                    <PersonAvatar name={r.employeeName} photoFileId={r.photoFileId} size={40} />
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 500 }} noWrap>
                        {r.employeeName}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" noWrap>
                        {r.employeeNo} · {r.roleOnSite ?? r.employeeType}
                      </Typography>
                      {r.paidIn ? (
                        <Tooltip title={W.sheet.lockedHint}>
                          <Chip
                            size="small"
                            icon={<LockOutlined />}
                            label={W.sheet.paidIn(r.paidIn)}
                            sx={{ mt: 0.5 }}
                          />
                        </Tooltip>
                      ) : null}
                    </Box>
                  </Box>

                  <ToggleButtonGroup
                    exclusive
                    value={m.status}
                    onChange={(_e, v: AttendanceStatus | null) => v && setStatus(r.employeeId, v)}
                    aria-label={`${W.sheet.title}: ${r.employeeName}`}
                    disabled={isFuture || locked}
                    sx={{ flexWrap: 'nowrap' }}
                  >
                    {ATTENDANCE_STATUSES.map((s) => (
                      <ToggleButton
                        key={s}
                        value={s}
                        color={STATUS_COLOR[s]}
                        aria-label={W.attendanceStatuses[s]}
                        sx={{
                          minWidth: { xs: 44, sm: 64 },
                          minHeight: 44,
                          px: { xs: 1, sm: 1.5 },
                          fontWeight: 600,
                        }}
                      >
                        <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>
                          {W.attendanceShort[s]}
                        </Box>
                        <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                          {W.attendanceStatuses[s]}
                        </Box>
                      </ToggleButton>
                    ))}
                  </ToggleButtonGroup>

                  <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                    {working ? (
                      <>
                        <TextField
                          type="time"
                          size="small"
                          label={W.sheet.checkIn}
                          value={m.checkIn}
                          onChange={(e) => update(r.employeeId, { checkIn: e.target.value })}
                          disabled={locked}
                          slotProps={{ inputLabel: { shrink: true } }}
                          sx={{ width: 120 }}
                        />
                        <TextField
                          type="time"
                          size="small"
                          label={W.sheet.checkOut}
                          value={m.checkOut}
                          onChange={(e) => update(r.employeeId, { checkOut: e.target.value })}
                          disabled={locked}
                          slotProps={{ inputLabel: { shrink: true } }}
                          sx={{ width: 120 }}
                        />
                        <TextField
                          type="number"
                          size="small"
                          label={W.sheet.breakMinutes}
                          value={m.breakMinutes}
                          onChange={(e) =>
                            update(r.employeeId, {
                              breakMinutes: Math.max(0, Math.min(240, Number(e.target.value) || 0)),
                            })
                          }
                          slotProps={{
                            inputLabel: { shrink: true },
                            htmlInput: { min: 0, max: 240, step: 15 },
                          }}
                          sx={{ width: 96 }}
                          disabled={locked}
                        />
                        <Typography
                          variant="body2"
                          sx={{ minWidth: 90 }}
                          color={calc?.otMinutes ? 'warning.dark' : 'text.secondary'}
                        >
                          {calc?.workedMinutes === null || calc === null
                            ? W.sheet.stillIn
                            : `${formatMinutes(calc.workedMinutes)}${calc.otMinutes ? ` · ${W.sheet.ot} ${formatMinutes(calc.otMinutes)}` : ''}`}
                        </Typography>
                      </>
                    ) : (
                      <Box sx={{ flex: 1 }} />
                    )}
                    {m.status && !locked ? (
                      <Button
                        size="small"
                        color="inherit"
                        onClick={() => update(r.employeeId, { status: null })}
                        sx={{ ml: 'auto' }}
                      >
                        {W.sheet.clear}
                      </Button>
                    ) : null}
                  </Box>
                  {err ? (
                    <Typography variant="body2" color="error.main" sx={{ gridColumn: '1 / -1' }}>
                      {err}
                    </Typography>
                  ) : null}
                </Box>
              );
            })}
          </Box>
          <Box
            sx={{
              position: 'sticky',
              bottom: 'var(--bottom-bar, 0px)',
              display: 'flex',
              alignItems: 'center',
              gap: 2,
              flexWrap: 'wrap',
              px: 2,
              py: 1.5,
              bgcolor: 'background.paper',
              borderTop: 1,
              borderColor: 'divider',
            }}
          >
            <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
              {W.sheet.summary(
                counts.PRESENT,
                counts.HALF_DAY,
                counts.ABSENT,
                counts.LEAVE,
                counts.none,
              )}
              {dirty ? (
                <Box component="span" sx={{ color: 'warning.dark', ml: 1 }}>
                  · {W.sheet.unsaved}
                </Box>
              ) : null}
            </Typography>
            <Button
              variant="contained"
              onClick={() => void save()}
              loading={saving}
              disabled={!dirty || isFuture}
            >
              {W.sheet.save}
            </Button>
          </Box>
        </Card>
      )}
    </Box>
  );
}
