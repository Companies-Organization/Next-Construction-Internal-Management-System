'use client';
import CloseIcon from '@mui/icons-material/Close';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { useId, type FormEventHandler, type ReactNode } from 'react';
import { t } from '@/lib/strings/en';

interface FormDialogProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  submitting: boolean;
  submitLabel?: string;
  /** Disable submit until the form has changes (edit forms). */
  submitDisabled?: boolean;
  /** General (non-field) error from the server. */
  error?: string | null;
  /** Wider dialogs for row editors. */
  maxWidth?: 'xs' | 'sm' | 'md' | 'lg';
  /** Shown on the left of the footer, e.g. a running total. */
  footerInfo?: ReactNode;
  /** 'error' for destructive actions such as voiding. */
  submitColor?: 'primary' | 'error';
  children: ReactNode;
}

/**
 * Dialog holding a form: title + subtitle + close button, divided body,
 * Cancel on the left and the primary action on the right. Full screen on phones.
 */
export function FormDialog({
  open,
  title,
  subtitle,
  onClose,
  onSubmit,
  submitting,
  submitLabel,
  submitDisabled,
  error,
  maxWidth = 'sm',
  footerInfo,
  submitColor = 'primary',
  children,
}: FormDialogProps) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const titleId = useId();
  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : onClose}
      fullScreen={fullScreen}
      maxWidth={maxWidth}
      aria-labelledby={titleId}
    >
      <Box
        component="form"
        onSubmit={onSubmit}
        noValidate
        sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, height: '100%' }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 2,
            px: 2.5,
            py: 2,
            borderBottom: 1,
            borderColor: 'divider',
          }}
        >
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography id={titleId} variant="h5" component="h2">
              {title}
            </Typography>
            {subtitle ? (
              <Typography variant="body1" color="text.secondary" sx={{ mt: 0.25 }}>
                {subtitle}
              </Typography>
            ) : null}
          </Box>
          <IconButton
            onClick={onClose}
            disabled={submitting}
            aria-label={t.common.close}
            sx={{ border: 1, borderColor: 'divider', width: 34, height: 34 }}
          >
            <CloseIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Box>
        <DialogContent sx={{ flex: 1 }}>
          <Stack spacing={2}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            {children}
          </Stack>
        </DialogContent>
        <DialogActions
          sx={{ borderTop: 1, borderColor: 'divider', justifyContent: 'space-between' }}
        >
          <Button variant="outlined" onClick={onClose} disabled={submitting}>
            {t.common.cancel}
          </Button>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, ml: 'auto' }}>
            {footerInfo}
            <Button
              type="submit"
              variant="contained"
              color={submitColor}
              loading={submitting}
              disabled={submitDisabled}
            >
              {submitLabel ?? t.common.save}
            </Button>
          </Box>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
