'use client';
import Add from '@mui/icons-material/Add';
import ContentCopyOutlined from '@mui/icons-material/ContentCopyOutlined';
import PrintOutlined from '@mui/icons-material/PrintOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Typography from '@mui/material/Typography';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { StatusChip } from '@/components/feedback/StatusChip';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FormTextField } from '@/components/form/fields';
import { FormDialog } from '@/components/form/FormDialog';
import { formatDateTime } from '@/lib/format';
import { t } from '@/lib/strings/en';
import { createPortalUserSchema, type CreatePortalUserInput } from '@/lib/validation/portal-user';
import { CLIENT_SIGN_IN } from '@/lib/auth/sign-in-paths';
import type { PortalUserRow } from '@/server/services/portal-user.service';
import {
  createPortalUserAction,
  resetPortalUserPasswordAction,
  setPortalUserActiveAction,
  type PortalCredentials,
} from '../actions';

const S = t.portalAccess;

/** Shown once, then gone: the username and generated password the admin hands to the client. */
interface Shown {
  fullName: string;
  username: string;
  password: string;
}

const suggestUsername = (clientNo: string, existing: number): string =>
  `${clientNo.toLowerCase()}${existing ? `-${existing + 1}` : ''}`;

export function PortalAccessCard({
  clientId,
  clientNo,
  clientName,
  users,
  canCreate,
}: {
  clientId: string;
  clientNo: string;
  clientName: string;
  users: PortalUserRow[];
  canCreate: boolean;
}) {
  const router = useRouter();
  const notify = useNotify();
  const confirm = useConfirm();
  const [creating, setCreating] = useState(false);
  const [shown, setShown] = useState<Shown | null>(null);

  const show = (c: PortalCredentials) =>
    setShown({ fullName: c.user.fullName, username: c.user.username, password: c.password });

  const reset = async (u: PortalUserRow) => {
    const ok = await confirm({
      title: S.reset,
      heading: S.resetTitle(u.fullName),
      body: S.resetBody,
      confirmLabel: S.reset,
    });
    if (!ok) return;
    const res = await resetPortalUserPasswordAction({ id: u.id });
    if (!res.ok) return notify.error(res.error);
    notify.success(S.resetDone);
    show(res.data);
    router.refresh();
  };

  const toggle = async (u: PortalUserRow) => {
    const disabling = u.isActive;
    const ok = await confirm({
      title: disabling ? S.disable : S.enable,
      heading: disabling ? S.disableTitle(u.fullName) : S.enableTitle(u.fullName),
      body: disabling ? S.disableBody : S.enableBody,
      confirmLabel: disabling ? S.disable : S.enable,
      destructive: disabling,
    });
    if (!ok) return;
    const res = await setPortalUserActiveAction({ id: u.id, isActive: !disabling });
    if (!res.ok) return notify.error(res.error);
    notify.success(disabling ? S.disabledOk : S.enabledOk);
    router.refresh();
  };

  return (
    <Card component="section" sx={{ gridColumn: '1 / -1' }}>
      <Box
        sx={{
          px: 2.5,
          py: 1.75,
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          flexWrap: 'wrap',
          borderBottom: 1,
          borderColor: 'divider',
        }}
      >
        <Box sx={{ flex: 1, minWidth: 220 }}>
          <Typography variant="h6" component="h2">
            {S.title}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {S.subtitle}
          </Typography>
        </Box>
        {canCreate ? (
          <Button variant="outlined" startIcon={<Add />} onClick={() => setCreating(true)}>
            {S.add}
          </Button>
        ) : null}
      </Box>
      <Box sx={{ p: 2.5, display: 'grid', gap: 1.5 }}>
        {users.length === 0 ? (
          <Typography color="text.secondary">{S.none}</Typography>
        ) : (
          users.map((u) => (
            <Box
              key={u.id}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 2,
                flexWrap: 'wrap',
                p: 1.5,
                border: 1,
                borderColor: 'divider',
                borderRadius: 2,
              }}
            >
              <Box sx={{ flex: '1 1 220px', minWidth: 0 }}>
                <Typography sx={{ fontWeight: 500 }}>{u.fullName}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {S.username}: {u.username}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {S.lastLogin}: {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : t.common.never}
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                <StatusChip
                  label={u.isActive ? S.active : S.disabled}
                  tone={u.isActive ? 'success' : 'neutral'}
                />
                {u.mustChangePassword ? <StatusChip label={S.mustChange} tone="warning" /> : null}
              </Box>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button size="small" variant="outlined" onClick={() => void reset(u)}>
                  {S.reset}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  color={u.isActive ? 'error' : 'primary'}
                  onClick={() => void toggle(u)}
                >
                  {u.isActive ? S.disable : S.enable}
                </Button>
              </Box>
            </Box>
          ))
        )}
      </Box>
      {creating ? (
        <CreatePortalUserDialog
          clientId={clientId}
          defaultUsername={suggestUsername(clientNo, users.length)}
          defaultName={clientName}
          onClose={() => setCreating(false)}
          onCreated={(c) => {
            setCreating(false);
            notify.success(S.created);
            show(c);
            router.refresh();
          }}
        />
      ) : null}
      {shown ? <CredentialsDialog creds={shown} onClose={() => setShown(null)} /> : null}
    </Card>
  );
}

function CreatePortalUserDialog({
  clientId,
  defaultUsername,
  defaultName,
  onClose,
  onCreated,
}: {
  clientId: string;
  defaultUsername: string;
  defaultName: string;
  onClose: () => void;
  onCreated: (c: PortalCredentials) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const form = useForm<CreatePortalUserInput>({
    resolver: zodResolver(createPortalUserSchema) as unknown as Resolver<CreatePortalUserInput>,
    defaultValues: { clientId, username: defaultUsername, fullName: defaultName },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const res = await createPortalUserAction(values);
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    onCreated(res.data);
  });
  return (
    <FormDialog
      open
      title={S.createTitle}
      subtitle={S.createSubtitle}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={S.add}
      error={error}
    >
      <FormTextField
        control={form.control}
        name="username"
        label={S.username}
        helperText={S.usernameHelp}
        required
        autoCapitalize="none"
        autoComplete="off"
      />
      <FormTextField
        control={form.control}
        name="fullName"
        label={S.fullName}
        required
        autoComplete="off"
      />
    </FormDialog>
  );
}

/** Opens a plain page with the sign-in details and prints it. Text is set with textContent. */
function printSheet(c: Shown, address: string): void {
  const w = window.open('', '_blank', 'width=720,height=800');
  if (!w) return;
  const d = w.document;
  d.title = S.sheetTitle;
  const style = d.createElement('style');
  style.textContent =
    'body{font-family:Arial,sans-serif;margin:48px;color:#111}h1{font-size:22px}' +
    'p{font-size:15px;line-height:1.5}.box{border:2px solid #111;border-radius:8px;padding:16px;margin:20px 0}' +
    '.k{font-size:12px;color:#555;text-transform:uppercase;margin-top:12px}' +
    '.v{font-size:20px;font-family:monospace;word-break:break-all}';
  d.head.appendChild(style);
  const add = (tag: string, text: string, cls?: string, parent: HTMLElement = d.body) => {
    const el = d.createElement(tag);
    el.textContent = text;
    if (cls) el.className = cls;
    parent.appendChild(el);
    return el;
  };
  add('h1', S.sheetTitle);
  add('p', S.sheetFor(c.fullName));
  const box = d.createElement('div');
  box.className = 'box';
  d.body.appendChild(box);
  add('div', S.signInAddress, 'k', box);
  add('div', address, 'v', box);
  add('div', S.username, 'k', box);
  add('div', c.username, 'v', box);
  add('div', S.password, 'k', box);
  add('div', c.password, 'v', box);
  add('p', S.sheetSteps);
  w.focus();
  w.print();
}

function CredentialsDialog({ creds, onClose }: { creds: Shown; onClose: () => void }) {
  const notify = useNotify();
  const address = `${window.location.origin}${CLIENT_SIGN_IN}`;
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify.success(S.copied);
    } catch {
      notify.error(t.common.genericError);
    }
  };
  const all = `${S.signInAddress}: ${address}\n${S.username}: ${creds.username}\n${S.password}: ${creds.password}`;
  const row = (label: string, value: string) => (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" color="text.secondary">
          {label}
        </Typography>
        <Typography sx={{ fontFamily: 'monospace', fontSize: '1.05rem', wordBreak: 'break-all' }}>
          {value}
        </Typography>
      </Box>
      <Button
        size="small"
        startIcon={<ContentCopyOutlined />}
        onClick={() => void copy(value)}
        aria-label={`${S.copy} ${label}`}
      >
        {S.copy}
      </Button>
    </Box>
  );
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth aria-labelledby="creds-title">
      <DialogTitle id="creds-title">{S.credsTitle}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2 }}>
        <Alert severity="warning">{S.credsWarning}</Alert>
        {row(S.signInAddress, address)}
        {row(S.username, creds.username)}
        {row(S.password, creds.password)}
        <Typography variant="body2" color="text.secondary">
          {S.changeAtFirst}
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2, gap: 1, flexWrap: 'wrap' }}>
        <Button startIcon={<ContentCopyOutlined />} onClick={() => void copy(all)}>
          {S.copyAll}
        </Button>
        <Button startIcon={<PrintOutlined />} onClick={() => printSheet(creds, address)}>
          {S.print}
        </Button>
        <Box sx={{ flex: 1 }} />
        <Button variant="contained" onClick={onClose}>
          {S.done}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
