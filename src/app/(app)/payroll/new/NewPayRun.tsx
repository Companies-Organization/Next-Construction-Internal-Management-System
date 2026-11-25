'use client';
import CalculateOutlined from '@mui/icons-material/CalculateOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs from 'dayjs';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { MoneyText } from '@/components/MoneyText';
import { PersonAvatar } from '@/components/PersonAvatar';
import { payTableSx, Stat, StatStrip } from '@/components/payroll/ui';
import { formatMinutes } from '@/lib/attendance';
import { formatLkr } from '@/lib/money';
import { cmpMoney, subMoney, sumMoney } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import type { PreviewRow } from '@/server/services/payroll.service';
import { createPayRunAction, previewPayRunAction } from '../actions';

const P = t.payroll;
const N = P.newPage;
const ISO = 'YYYY-MM-DD';

/** Pick dates → see wages worked out from attendance → choose people → create the pay run. */
export function NewPayRun({ suggestedFrom }: { suggestedFrom: string | null }) {
  const router = useRouter();
  const notify = useNotify();
  const today = dayjs().format(ISO);
  const initialFrom =
    suggestedFrom && suggestedFrom <= today ? suggestedFrom : dayjs().startOf('month').format(ISO);
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(today);
  const [rows, setRows] = useState<PreviewRow[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const changeDates = (f: string, tt: string) => {
    setFrom(f);
    setTo(tt);
    setRows(null); // amounts no longer match the dates
  };

  const calculate = async () => {
    setBusy(true);
    setError(null);
    setFieldErrors({});
    const res = await previewPayRunAction({ periodFrom: from, periodTo: to });
    setBusy(false);
    if (!res.ok) {
      setFieldErrors(res.fieldErrors ?? {});
      if (!res.fieldErrors) setError(res.error);
      return;
    }
    setRows(res.data);
    setSelected(new Set(res.data.filter((r) => !r.blockedBy).map((r) => r.employeeId)));
  };

  const create = async () => {
    if (!rows) return;
    setBusy(true);
    setError(null);
    const res = await createPayRunAction({
      periodFrom: from,
      periodTo: to,
      employeeIds: rows.filter((r) => selected.has(r.employeeId)).map((r) => r.employeeId),
      notes,
    });
    if (!res.ok) {
      setBusy(false);
      setError(res.fieldErrors?.employeeIds?.join(' ') ?? res.error);
      return;
    }
    notify.success(N.created(res.data.payRunNo));
    router.push(`/payroll/${res.data.id}`);
  };

  const chosen = rows?.filter((r) => selected.has(r.employeeId)) ?? [];
  const sum = (k: 'grossPay' | 'advanceDeduction' | 'netPay') => sumMoney(chosen.map((r) => r[k]));
  const selectable = rows?.filter((r) => !r.blockedBy) ?? [];
  const allOn = selectable.length > 0 && selectable.every((r) => selected.has(r.employeeId));
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <>
      <PageHeader title={P.newRun} subtitle={N.subtitle} />
      <Box sx={{ display: 'grid', gap: 2.5 }}>
        <Card sx={{ p: 2.5, display: 'grid', gap: 1.5 }}>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <Box>
              <Typography variant="body2" sx={{ mb: 0.75, fontWeight: 500 }}>
                {P.f.from}
              </Typography>
              <DatePicker
                value={dayjs(from)}
                onChange={(v) => v?.isValid() && changeDates(v.format(ISO), to)}
                format="DD/MM/YYYY"
                maxDate={dayjs()}
                slotProps={{
                  textField: {
                    sx: { width: 180 },
                    error: !!fieldErrors.periodFrom,
                    helperText: fieldErrors.periodFrom?.[0],
                    inputProps: { 'aria-label': P.f.from },
                  },
                }}
              />
            </Box>
            <Box>
              <Typography variant="body2" sx={{ mb: 0.75, fontWeight: 500 }}>
                {P.f.to}
              </Typography>
              <DatePicker
                value={dayjs(to)}
                onChange={(v) => v?.isValid() && changeDates(from, v.format(ISO))}
                format="DD/MM/YYYY"
                maxDate={dayjs()}
                slotProps={{
                  textField: {
                    sx: { width: 180 },
                    error: !!fieldErrors.periodTo,
                    helperText: fieldErrors.periodTo?.[0],
                    inputProps: { 'aria-label': P.f.to },
                  },
                }}
              />
            </Box>
            <Button
              variant="contained"
              startIcon={<CalculateOutlined />}
              onClick={() => void calculate()}
              disabled={busy}
              sx={{ mt: 3.4 }}
            >
              {N.calculate}
            </Button>
          </Box>
          <Typography variant="body2" color="text.secondary">
            {N.rules}
          </Typography>
        </Card>

        {error ? <Alert severity="error">{error}</Alert> : null}

        {rows ? (
          <Card>
            {rows.length === 0 ? (
              <EmptyState title={N.empty} body={N.emptyBody} />
            ) : (
              <>
                <StatStrip columns={4}>
                  <Stat label={P.f.employees} value={N.selected(chosen.length)} />
                  <Stat label={P.f.gross} value={formatLkr(sum('grossPay'))} />
                  <Stat label={P.f.advances} value={formatLkr(sum('advanceDeduction'))} />
                  <Stat label={P.f.net} value={formatLkr(sum('netPay'))} color="primary.dark" />
                </StatStrip>
                <TableContainer>
                  <Table size="small" sx={payTableSx}>
                    <TableHead>
                      <TableRow>
                        <TableCell padding="checkbox">
                          <Checkbox
                            checked={allOn}
                            indeterminate={!allOn && chosen.length > 0}
                            onChange={() =>
                              setSelected(
                                allOn ? new Set() : new Set(selectable.map((r) => r.employeeId)),
                              )
                            }
                            slotProps={{ input: { 'aria-label': t.common.selectAll } }}
                          />
                        </TableCell>
                        <TableCell>{P.f.employee}</TableCell>
                        <TableCell>{P.f.sites}</TableCell>
                        <TableCell align="right">{P.f.days}</TableCell>
                        <TableCell align="right">{P.f.ot}</TableCell>
                        <TableCell align="right">{P.f.dayRate}</TableCell>
                        <TableCell align="right">{P.f.basic}</TableCell>
                        <TableCell align="right">{P.f.otPay}</TableCell>
                        <TableCell align="right">{P.f.gross}</TableCell>
                        <TableCell align="right">{P.f.advance}</TableCell>
                        <TableCell align="right">{P.f.net}</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {rows.map((r) => {
                        const carry = subMoney(r.advanceBalance, r.advanceDeduction);
                        return (
                          <TableRow
                            key={r.employeeId}
                            hover
                            sx={{ opacity: r.blockedBy ? 0.6 : 1 }}
                            onClick={() => !r.blockedBy && toggle(r.employeeId)}
                          >
                            <TableCell padding="checkbox">
                              <Checkbox
                                checked={selected.has(r.employeeId)}
                                disabled={!!r.blockedBy}
                                slotProps={{ input: { 'aria-label': r.employeeName } }}
                              />
                            </TableCell>
                            <TableCell>
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                                <PersonAvatar name={r.employeeName} photoFileId={r.photoFileId} />
                                <Box>
                                  <Typography sx={{ fontWeight: 500 }}>{r.employeeName}</Typography>
                                  <Typography variant="body2" color="text.secondary">
                                    {r.employeeNo} · {r.typeName}
                                  </Typography>
                                </Box>
                                {r.blockedBy ? (
                                  <Chip size="small" label={N.blocked(r.blockedBy)} />
                                ) : null}
                              </Box>
                            </TableCell>
                            <TableCell>
                              {r.sites.map((s) => (
                                <Typography key={s.siteId} variant="body2">
                                  {s.siteNo}{' '}
                                  <Box component="span" sx={{ color: 'text.secondary' }}>
                                    {s.paidDays}d
                                  </Box>
                                </Typography>
                              ))}
                            </TableCell>
                            <TableCell align="right">{r.paidDays}</TableCell>
                            <TableCell
                              align="right"
                              sx={{ color: r.otMinutes ? 'warning.dark' : undefined }}
                            >
                              {r.otMinutes ? formatMinutes(r.otMinutes) : '—'}
                            </TableCell>
                            <TableCell align="right">
                              <MoneyText value={r.dayRate} />
                            </TableCell>
                            <TableCell align="right">
                              <MoneyText value={r.basicPay} />
                            </TableCell>
                            <TableCell align="right">
                              <MoneyText value={r.otPay} />
                            </TableCell>
                            <TableCell align="right">
                              <MoneyText value={r.grossPay} />
                            </TableCell>
                            <TableCell align="right">
                              {cmpMoney(r.advanceDeduction, '0') > 0 ? (
                                <Box>
                                  <MoneyText value={`-${r.advanceDeduction}`} color="error.main" />
                                  {cmpMoney(carry, '0') > 0 ? (
                                    <Typography variant="body2" color="text.secondary">
                                      {N.advanceLeft(formatLkr(carry))}
                                    </Typography>
                                  ) : null}
                                </Box>
                              ) : (
                                '—'
                              )}
                            </TableCell>
                            <TableCell align="right" sx={{ fontWeight: 500 }}>
                              <MoneyText value={r.netPay} />
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
                <Box
                  sx={{
                    p: 2.5,
                    borderTop: 1,
                    borderColor: 'divider',
                    display: 'grid',
                    gap: 1.5,
                  }}
                >
                  <Box>
                    <Typography variant="body2" sx={{ mb: 0.75, fontWeight: 500 }}>
                      {P.f.notes}
                    </Typography>
                    <TextField
                      fullWidth
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={N.notesPh}
                      slotProps={{ htmlInput: { maxLength: 300, 'aria-label': P.f.notes } }}
                    />
                  </Box>
                  <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ flex: 1, minWidth: 240 }}
                    >
                      {N.createHint}
                    </Typography>
                    <Button
                      variant="contained"
                      onClick={() => void create()}
                      disabled={busy || chosen.length === 0}
                    >
                      {N.create}
                    </Button>
                  </Box>
                </Box>
              </>
            )}
          </Card>
        ) : null}
      </Box>
    </>
  );
}
