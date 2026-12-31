'use client';
import { apiFetch } from '@/lib/http/api-fetch';
import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import PictureAsPdfOutlined from '@mui/icons-material/PictureAsPdfOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useId, useRef, useState } from 'react';
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { fileTypeKind, fileUrl, PURPOSE_RULES, type FilePurpose } from '@/lib/files';
import { shrinkImage } from '@/lib/image-shrink';
import { t } from '@/lib/strings/en';
import { FieldShell } from './FieldShell';

const TYPE_MESSAGE = { pdf: t.files.typePdf, image: t.files.typeImage, jpgPng: t.files.typeJpgPng };
const HINT = { pdf: t.files.hintPdf, image: t.files.hintImage, jpgPng: t.files.hintLogo };

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  purpose: FilePurpose;
  helperText?: string;
  /** Round preview for profile photos. */
  round?: boolean;
}

/** Uploads one file right away and keeps its id in the form. Shows a preview. */
export function FileUploadField<T extends FieldValues>({
  control,
  name,
  label,
  purpose,
  helperText,
  round,
}: Props<T>) {
  const inputId = `u-${useId()}`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPdf, setIsPdf] = useState<Record<string, boolean>>({});
  const rules = PURPOSE_RULES[purpose];

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const id = (field.value as string | null) || null;

        const upload = async (picked: File) => {
          setError(null);
          if (!rules.mimes.includes(picked.type as never)) {
            setError(TYPE_MESSAGE[fileTypeKind(rules.mimes)]);
            return;
          }
          setUploading(true);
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
            const json = (await res.json()) as { id?: string; mimeType?: string; error?: string };
            if (!res.ok || !json.id) throw new Error(json.error ?? t.files.failed);
            setIsPdf((m) => ({ ...m, [json.id!]: json.mimeType === 'application/pdf' }));
            field.onChange(json.id);
          } catch (err) {
            setError(err instanceof Error ? err.message : t.files.failed);
          } finally {
            setUploading(false);
            if (inputRef.current) inputRef.current.value = '';
          }
        };

        const size = round ? 96 : 120;
        return (
          <FieldShell
            label={label}
            htmlFor={inputId}
            error={error ?? fieldState.error?.message}
            helperText={helperText}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <Box
                sx={{
                  width: size,
                  height: round ? size : 80,
                  borderRadius: round ? '50%' : 2,
                  border: 1,
                  borderColor: 'divider',
                  borderStyle: id ? 'solid' : 'dashed',
                  bgcolor: 'grey50',
                  overflow: 'hidden',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                }}
              >
                {id ? (
                  isPdf[id] ? (
                    <PictureAsPdfOutlined color="error" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element -- private, auth-checked file
                    <img
                      loading="lazy"
                      decoding="async"
                      src={fileUrl(id)}
                      alt=""
                      onError={() => setIsPdf((m) => ({ ...m, [id]: true }))}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  )
                ) : (
                  <CloudUploadOutlined sx={{ color: 'text.disabled' }} />
                )}
              </Box>
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 0.75,
                  alignItems: 'flex-start',
                }}
              >
                <input
                  ref={inputRef}
                  id={inputId}
                  type="file"
                  hidden
                  accept={rules.mimes.join(',')}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void upload(f);
                  }}
                />
                <Box sx={{ display: 'flex', gap: 0.5 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    loading={uploading}
                    onClick={() => inputRef.current?.click()}
                  >
                    {id ? t.files.replace : t.files.upload}
                  </Button>
                  {id ? (
                    <>
                      <Button size="small" href={fileUrl(id)} target="_blank" rel="noopener">
                        {t.files.view}
                      </Button>
                      <Tooltip title={t.common.remove}>
                        <IconButton
                          size="small"
                          onClick={() => field.onChange(null)}
                          aria-label={`${t.common.remove} ${label}`}
                        >
                          <DeleteOutline fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </>
                  ) : null}
                </Box>
                <Typography variant="caption" color="text.secondary">
                  {HINT[fileTypeKind(rules.mimes)]}
                </Typography>
              </Box>
            </Box>
          </FieldShell>
        );
      }}
    />
  );
}
