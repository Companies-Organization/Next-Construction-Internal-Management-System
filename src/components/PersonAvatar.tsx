import Avatar from '@mui/material/Avatar';
import { fileUrl } from '@/lib/files';

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

/** Photo if there is one, otherwise initials on a tinted circle. */
export function PersonAvatar({
  name,
  photoFileId,
  size = 36,
}: {
  name: string;
  photoFileId?: string | null;
  size?: number;
}) {
  return (
    <Avatar
      src={photoFileId ? fileUrl(photoFileId) : undefined}
      alt=""
      sx={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.36),
        fontWeight: 600,
        bgcolor: 'primary.lighter',
        color: 'primary.dark',
      }}
    >
      {initialsOf(name)}
    </Avatar>
  );
}
