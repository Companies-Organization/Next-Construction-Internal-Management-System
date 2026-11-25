'use client';
import HelpOutlineRounded from '@mui/icons-material/HelpOutlineRounded';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Typography from '@mui/material/Typography';
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { t } from '@/lib/strings/en';

export interface ConfirmOptions {
  /** Short header, e.g. "Disable user". */
  title: string;
  /** The question, e.g. "Disable Kamal Perera?" */
  heading?: string;
  body?: string;
  confirmLabel?: string;
  /** Red confirm button for destructive actions. */
  destructive?: boolean;
}

type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>;
const ConfirmContext = createContext<ConfirmFn | null>(null);

/** `const confirm = useConfirm(); if (await confirm({...})) { ... }` */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((o) => {
    setOpts(o);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const finish = (value: boolean) => {
    resolver.current?.(value);
    resolver.current = null;
    setOpts(null);
  };

  const tone = opts?.destructive ? 'error' : 'primary';
  const Icon = opts?.destructive ? WarningAmberRounded : HelpOutlineRounded;

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog open={!!opts} onClose={() => finish(false)} maxWidth="xs">
        <DialogTitle sx={{ borderBottom: 1, borderColor: 'divider' }}>{opts?.title}</DialogTitle>
        <DialogContent sx={{ textAlign: 'center', py: 3.5 }}>
          <Box
            sx={{
              width: 64,
              height: 64,
              mx: 'auto',
              mb: 2,
              borderRadius: '50%',
              display: 'grid',
              placeItems: 'center',
              bgcolor: `${tone}.lighter`,
              color: `${tone}.main`,
            }}
          >
            <Icon sx={{ fontSize: 32 }} />
          </Box>
          {opts?.heading ? (
            <Typography variant="h5" component="p" sx={{ mb: 0.75 }}>
              {opts.heading}
            </Typography>
          ) : null}
          {opts?.body ? <Typography color="text.secondary">{opts.body}</Typography> : null}
        </DialogContent>
        <DialogActions
          sx={{ borderTop: 1, borderColor: 'divider', justifyContent: 'space-between' }}
        >
          <Button variant="outlined" onClick={() => finish(false)}>
            {t.common.cancel}
          </Button>
          <Button variant="contained" color={tone} onClick={() => finish(true)} autoFocus>
            {opts?.confirmLabel ?? t.common.confirm}
          </Button>
        </DialogActions>
      </Dialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used inside ConfirmProvider');
  return ctx;
}
