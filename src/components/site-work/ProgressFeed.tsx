import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { fileUrl } from '@/lib/files';
import { formatDate } from '@/lib/format';
import { t } from '@/lib/strings/en';

const P = t.siteProgress;

/** The only things a client ever sees of a day: what was done, how many, and photos. */
export interface ProgressCore {
  id: string;
  workDate: string;
  description: string;
  labourerCount: number;
  photoFileIds: string[];
}

/** Days of progress, newest first. `extra` adds staff details and buttons under a day. */
export function ProgressFeed<T extends ProgressCore>({
  records,
  extra,
}: {
  records: T[];
  extra?: (record: T) => ReactNode;
}) {
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {records.map((r) => (
        <Card component="article" key={r.id} sx={{ p: 2.5 }} aria-label={formatDate(r.workDate)}>
          <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography variant="h6" component="h3">
              {formatDate(r.workDate)}
            </Typography>
            <Chip size="small" variant="outlined" label={P.labourers(r.labourerCount)} />
          </Box>
          <Typography sx={{ mt: 1, whiteSpace: 'pre-wrap' }}>{r.description}</Typography>
          {r.photoFileIds.length ? (
            <Box
              sx={{
                mt: 1.5,
                display: 'grid',
                gap: 1,
                gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
              }}
            >
              {r.photoFileIds.map((id, i) => (
                <Box
                  key={id}
                  component="a"
                  href={fileUrl(id)}
                  target="_blank"
                  rel="noopener"
                  aria-label={`${t.files.view} ${i + 1}`}
                  sx={{
                    aspectRatio: '4 / 3',
                    borderRadius: 2,
                    overflow: 'hidden',
                    border: 1,
                    borderColor: 'divider',
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- private, auth-checked file */}
                  <img
                    loading="lazy"
                    decoding="async"
                    src={fileUrl(id)}
                    alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                </Box>
              ))}
            </Box>
          ) : null}
          {extra ? extra(r) : null}
        </Card>
      ))}
    </Box>
  );
}
