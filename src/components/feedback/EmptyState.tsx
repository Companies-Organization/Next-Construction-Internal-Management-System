import InboxOutlined from '@mui/icons-material/InboxOutlined';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <Box sx={{ py: 6, px: 2, textAlign: 'center', color: 'text.secondary' }}>
      <InboxOutlined sx={{ fontSize: 40, mb: 1, opacity: 0.6 }} />
      <Typography variant="subtitle1" component="p" sx={{ color: 'text.primary' }}>
        {title}
      </Typography>
      {body ? <Typography variant="body2">{body}</Typography> : null}
      {action ? <Box sx={{ mt: 2 }}>{action}</Box> : null}
    </Box>
  );
}
