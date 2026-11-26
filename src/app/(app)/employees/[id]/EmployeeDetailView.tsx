'use client';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import EditOutlined from '@mui/icons-material/EditOutlined';
import PictureAsPdfOutlined from '@mui/icons-material/PictureAsPdfOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { DetailList } from '@/components/DetailList';
import { DetailSection } from '@/components/DetailSection';
import { HistoryTimeline } from '@/components/HistoryTimeline';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { StatusChip } from '@/components/feedback/StatusChip';
import { LinkButton } from '@/components/LinkButton';
import { PersonAvatar } from '@/components/PersonAvatar';
import { fileUrl } from '@/lib/files';
import { formatDate } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import { ageOn } from '@/lib/nic';
import { formatPhone } from '@/lib/phone';
import { t } from '@/lib/strings/en';
import type { EmployeeDetail, HistoryEntry } from '@/server/services/employee.service';
import { deleteEmployeeAction } from '../actions';
import { EmployeeAttendance } from '@/components/attendance/EmployeeAttendance';
import { EmployeePay } from '@/components/payroll/EmployeePay';
import { EmployeeSites } from '@/components/attendance/EmployeeSites';
import { TODAY_TONE, todayDetail } from '@/components/attendance/TodayChip';
import type { AssignmentRow, TodayInfo } from '@/server/services/workforce.service';
import { STATUS_TONE } from '../EmployeesTable';

const S = t.employees;

function DocThumb({ id, label }: { id: string | null; label: string }) {
  const [pdf, setPdf] = useState(false);
  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 0.75 }}>
        {label}
      </Typography>
      {id ? (
        <Box
          component="a"
          href={fileUrl(id)}
          target="_blank"
          rel="noopener"
          aria-label={`${t.common.view} ${label}`}
          sx={{
            display: 'grid',
            placeItems: 'center',
            width: 160,
            height: 100,
            borderRadius: 2,
            border: 1,
            borderColor: 'divider',
            overflow: 'hidden',
            bgcolor: 'grey50',
          }}
        >
          {pdf ? (
            <PictureAsPdfOutlined color="error" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- private, auth-checked file
            <img
              decoding="async"
              src={fileUrl(id)}
              alt=""
              onError={() => setPdf(true)}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          )}
        </Box>
      ) : (
        <Typography color="text.secondary">—</Typography>
      )}
    </Box>
  );
}

const FIELD_LABELS = S.fields as Record<string, string>;
function fieldLabel(key: string): string {
  const map: Record<string, string> = {
    primaryTypeName: S.fields.type,
    emergencyContactName: `${S.sections.emergency}: ${S.fields.emergencyName}`,
    emergencyContactPhone: `${S.sections.emergency}: ${S.fields.emergencyPhone}`,
    emergencyContactRelationship: `${S.sections.emergency}: ${S.fields.emergencyRelationship}`,
    addressLine: S.fields.address,
    photoFileId: S.fields.photo,
    nicFrontFileId: S.fields.nicFront,
    nicBackFileId: S.fields.nicBack,
  };
  return map[key] ?? t.workforce.history[key] ?? FIELD_LABELS[key] ?? key;
}

const MONEY_FIELDS = new Set(['payRate', 'otHourlyRate']);
const formatHistoryValue = (field: string, v: unknown) =>
  MONEY_FIELDS.has(field) && typeof v === 'string' ? formatLkr(v) : undefined;

export function EmployeeDetailView({
  employee: e,
  history,
  assignments,
  today,
}: {
  employee: EmployeeDetail;
  history: HistoryEntry[];
  assignments: AssignmentRow[];
  today: TodayInfo | null;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotify();
  const [tab, setTab] = useState<'details' | 'sites' | 'attendance' | 'pay' | 'history'>('details');
  const fullName = `${e.firstName} ${e.lastName}`;
  const mainPhone = e.phones[0];

  const remove = async () => {
    const ok = await confirm({
      title: S.deleteTitle,
      heading: S.deleteHeading(fullName),
      body: S.deleteBody,
      confirmLabel: t.common.delete,
      destructive: true,
    });
    if (!ok) return;
    const res = await deleteEmployeeAction({ id: e.id });
    if (!res.ok) return notify.error(res.error);
    notify.success(S.deleted);
    router.push('/employees');
    router.refresh();
  };

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Card>
        <Box sx={{ p: 2.5, display: 'flex', gap: 2.5, alignItems: 'center', flexWrap: 'wrap' }}>
          <PersonAvatar name={fullName} photoFileId={e.photoFileId} size={72} />
          <Box sx={{ flex: '1 1 240px', minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="h4" component="h1">
                {fullName}
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                label={e.employeeNo}
                sx={{ borderColor: 'divider', fontWeight: 600 }}
              />
              <StatusChip label={S.statuses[e.status]} tone={STATUS_TONE[e.status]} />
              {today && e.status === 'ACTIVE' ? (
                <StatusChip
                  label={t.workforce.todayStatuses[today.status]}
                  tone={TODAY_TONE[today.status]}
                />
              ) : null}
              {e.doNotRehire ? <StatusChip label={S.fields.doNotRehire} tone="error" /> : null}
            </Box>
            <Typography color="text.secondary" sx={{ mt: 0.5 }}>
              {e.primaryTypeName} · {S.skillLevels[e.skillLevel]} ·{' '}
              {S.employmentTypes[e.employmentType]}
              {mainPhone ? ` · ${formatPhone(mainPhone.number)}` : ''}
            </Typography>
            {today && e.status === 'ACTIVE' ? (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                {t.workforce.today}: {todayDetail(today)}
              </Typography>
            ) : null}
          </Box>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button
              variant="outlined"
              color="error"
              startIcon={<DeleteOutline />}
              onClick={() => void remove()}
            >
              {t.common.delete}
            </Button>
            <LinkButton
              href={`/employees/${e.id}/edit`}
              variant="contained"
              startIcon={<EditOutlined />}
            >
              {t.common.edit}
            </LinkButton>
          </Box>
        </Box>
        <Divider />
        <Tabs value={tab} onChange={(_ev, v: typeof tab) => setTab(v)} sx={{ px: 2 }}>
          <Tab value="details" label={S.tabs.details} />
          <Tab value="sites" label={`${t.workforce.employee.sitesTab} (${assignments.length})`} />
          <Tab value="attendance" label={t.workforce.employee.attendanceTab} />
          <Tab value="pay" label={t.payroll.employee.tab} />
          <Tab value="history" label={`${S.tabs.history} (${history.length})`} />
        </Tabs>
      </Card>

      {tab === 'details' ? (
        <Box
          sx={{
            display: 'grid',
            gap: 2.5,
            gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
            alignItems: 'start',
          }}
        >
          <DetailSection title={S.sections.personal}>
            <DetailList
              items={[
                { label: S.fields.firstName, value: e.firstName },
                { label: S.fields.lastName, value: e.lastName },
                { label: S.fields.nameWithInitials, value: e.nameWithInitials },
                { label: S.fields.callingName, value: e.callingName },
                { label: S.fields.nic, value: e.nic },
                { label: S.fields.gender, value: S.genders[e.gender] },
                { label: S.fields.dateOfBirth, value: formatDate(e.dateOfBirth) },
                { label: S.fields.age, value: ageOn(e.dateOfBirth) },
              ]}
            />
          </DetailSection>
          <DetailSection title={S.sections.work}>
            <DetailList
              items={[
                { label: S.fields.type, value: e.primaryTypeName },
                { label: S.fields.skills, value: e.skills.map((s) => s.name).join(', ') },
                { label: S.fields.skillLevel, value: S.skillLevels[e.skillLevel] },
                { label: S.fields.employmentType, value: S.employmentTypes[e.employmentType] },
                {
                  label:
                    e.employmentType === 'MONTHLY'
                      ? S.fields.payRateMonthly
                      : e.employmentType === 'CONTRACT'
                        ? S.fields.payRateContract
                        : S.fields.payRateDaily,
                  value: formatLkr(e.payRate),
                },
                { label: S.fields.otHourlyRate, value: formatLkr(e.otHourlyRate) },
                { label: S.fields.joinDate, value: formatDate(e.joinDate) },
                { label: S.fields.leftDate, value: formatDate(e.leftDate) },
                ...(e.doNotRehire
                  ? [{ label: S.fields.doNotRehireReason, value: e.doNotRehireReason }]
                  : []),
              ]}
            />
          </DetailSection>
          <DetailSection title={S.sections.contact}>
            <DetailList
              items={[
                {
                  label: S.fields.phones,
                  value: (
                    <Box component="span" sx={{ display: 'grid', gap: 0.25 }}>
                      {e.phones.map((p) => (
                        <span key={p.number}>
                          <Box
                            component="a"
                            href={`tel:${p.number}`}
                            sx={{ color: 'primary.main' }}
                          >
                            {formatPhone(p.number)}
                          </Box>{' '}
                          <Typography component="span" variant="body2" color="text.secondary">
                            {t.phones.labels[p.label]}
                            {p.isPrimary ? ` · ${t.phones.main}` : ''}
                          </Typography>
                        </span>
                      ))}
                    </Box>
                  ),
                },
                { label: S.fields.address, value: e.addressLine },
                { label: S.fields.city, value: e.city },
                { label: S.fields.district, value: e.district },
                { label: S.fields.province, value: e.province },
              ]}
            />
          </DetailSection>
          <Box sx={{ display: 'grid', gap: 2.5 }}>
            <DetailSection title={S.sections.emergency}>
              <DetailList
                columns={3}
                items={[
                  { label: S.fields.emergencyName, value: e.emergencyContactName },
                  {
                    label: S.fields.emergencyPhone,
                    value: e.emergencyContactPhone ? formatPhone(e.emergencyContactPhone) : null,
                  },
                  { label: S.fields.emergencyRelationship, value: e.emergencyContactRelationship },
                ]}
              />
            </DetailSection>
            <DetailSection title={S.sections.bank}>
              <DetailList
                columns={3}
                items={[
                  { label: S.fields.bankName, value: e.bankName },
                  { label: S.fields.bankBranch, value: e.bankBranch },
                  { label: S.fields.bankAccountNo, value: e.bankAccountNo },
                ]}
              />
            </DetailSection>
          </Box>
          <DetailSection title={S.sections.documents}>
            <Box sx={{ display: 'flex', gap: 2.5, flexWrap: 'wrap' }}>
              <DocThumb id={e.photoFileId} label={S.fields.photo} />
              <DocThumb id={e.nicFrontFileId} label={S.fields.nicFront} />
              <DocThumb id={e.nicBackFileId} label={S.fields.nicBack} />
            </Box>
          </DetailSection>
          <DetailSection title={S.sections.notes}>
            <Typography
              sx={{ whiteSpace: 'pre-wrap' }}
              color={e.notes ? 'text.primary' : 'text.secondary'}
            >
              {e.notes || '—'}
            </Typography>
          </DetailSection>
        </Box>
      ) : tab === 'sites' ? (
        <EmployeeSites assignments={assignments} />
      ) : tab === 'attendance' ? (
        <EmployeeAttendance employeeId={e.id} />
      ) : tab === 'pay' ? (
        <EmployeePay
          employee={{
            id: e.id,
            name: `${e.firstName} ${e.lastName}`,
            active: e.status === 'ACTIVE',
          }}
        />
      ) : (
        <DetailSection title={S.tabs.history}>
          <HistoryTimeline
            history={history}
            fieldLabel={fieldLabel}
            formatValue={formatHistoryValue}
          />
        </DetailSection>
      )}
    </Box>
  );
}
