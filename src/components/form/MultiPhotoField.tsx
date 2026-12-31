'use client';
import { apiFetch } from '@/lib/http/api-fetch';
import AddPhotoAlternateOutlined from '@mui/icons-material/AddPhotoAlternateOutlined';
import Close from '@mui/icons-material/Close';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import { useId, useRef, useState } from 'react';
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { fileUrl, PURPOSE_RULES, type FilePurpose } from '@/lib/files';
import { shrinkImage } from '@/lib/image-shrink';
import { t } from '@/lib/strings/en';
import { FieldShell } from './FieldShell';

/** Several photos: uploads each right away and keeps the list of file ids in the form. */
export function MultiPhotoField<T extends FieldValues>({
  control,
  name,
  label,
  purpose,
  max = 20,
}: {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  purpose: FilePurpose;
  max?: number;
}) {
  const inputId = `mp-${useId()}`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const rules = PURPOSE_RULES[purpose];

  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => {
        const ids = (field.value as string[] | undefined) ?? [];

        const uploadAll = async (files: File[]) => {
          setError(null);
          const room = max - ids.length;
          const batch = files.slice(0, room);
          if (files.length > room) setError(t.files.tooMany(max));
          let next = [...ids];
          for (const picked of batch) {
            if (!rules.mimes.includes(picked.type as never)) {
              setError(t.files.typeImage);
              continue;
            }
            setUploading((n) => n + 1);
            try {
              // The size limit applies to what is actually sent.
              const file = await shrinkImage(picked, purpose);
              if (file.size > rules.maxBytes) {
                throw new Error(t.files.tooLarge(Math.round(rules.maxBytes / 1024 / 1024)));
              }
              const body = new FormData();
              body.set('file', file);
              body.set('purpose', purpose);
              const res = await apiFetch('/api/files', { method: 'POST', body });
              const json = (await res.json()) as { id?: string; error?: string };
              if (!res.ok || !json.id) throw new Error(json.error ?? t.files.failed);
              next = [...next, json.id];
              field.onChange(next);
            } catch (err) {
              setError(err instanceof Error ? err.message : t.files.failed);
            } finally {
              setUploading((n) => n - 1);
            }
          }
          if (inputRef.current) inputRef.current.value = '';
        };

        return (
          <FieldShell
            label={label}
            htmlFor={inputId}
            error={error ?? undefined}
            helperText={t.files.hintPhotos(max)}
          >
            <Box
              sx={{
                display: 'grid',
                gap: 1.25,
                gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))',
              }}
            >
              {ids.map((id, i) => (
                <Box
                  key={id}
                  sx={{
                    position: 'relative',
                    aspectRatio: '4 / 3',
                    borderRadius: 2,
                    overflow: 'hidden',
                    border: 1,
                    borderColor: 'divider',
                  }}
                >
                  <Box
                    component="a"
                    href={fileUrl(id)}
                    target="_blank"
                    rel="noopener"
                    aria-label={`${t.files.view} ${i + 1}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- private, auth-checked file */}
                    <img
                      loading="lazy"
                      decoding="async"
                      src={fileUrl(id)}
                      alt=""
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block',
                      }}
                    />
                  </Box>
                  <IconButton
                    size="small"
                    aria-label={`${t.common.remove} ${i + 1}`}
                    onClick={() => field.onChange(ids.filter((x) => x !== id))}
                    sx={{
                      position: 'absolute',
                      top: 4,
                      right: 4,
                      bgcolor: 'background.paper',
                      opacity: 0.92,
                      '&:hover': { bgcolor: 'background.paper', opacity: 1 },
                    }}
                  >
                    <Close sx={{ fontSize: 16 }} />
                  </IconButton>
                </Box>
              ))}
              {ids.length < max ? (
                <Button
                  variant="outlined"
                  onClick={() => inputRef.current?.click()}
                  loading={uploading > 0}
                  sx={{
                    aspectRatio: '4 / 3',
                    borderStyle: 'dashed',
                    flexDirection: 'column',
                    gap: 0.5,
                    color: 'text.secondary',
                  }}
                >
                  <AddPhotoAlternateOutlined />
                  <Typography variant="caption">{t.files.addPhotos}</Typography>
                </Button>
              ) : null}
            </Box>
            <input
              ref={inputRef}
              id={inputId}
              type="file"
              hidden
              multiple
              accept={rules.mimes.join(',')}
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                if (files.length) void uploadAll(files);
              }}
            />
          </FieldShell>
        );
      }}
    />
  );
}
