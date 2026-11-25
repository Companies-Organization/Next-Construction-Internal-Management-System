import PrecisionManufacturingOutlined from '@mui/icons-material/PrecisionManufacturingOutlined';
import Avatar from '@mui/material/Avatar';
import { fileUrl } from '@/lib/files';

/** First photo of a machine, or a machine icon. */
export function MachineThumb({
  photoFileId,
  size = 40,
}: {
  photoFileId: string | null;
  size?: number;
}) {
  return (
    <Avatar
      variant="rounded"
      src={photoFileId ? fileUrl(photoFileId) : undefined}
      alt=""
      sx={{
        width: size,
        height: size,
        borderRadius: 2,
        bgcolor: 'grey50',
        color: 'text.secondary',
        border: 1,
        borderColor: 'divider',
      }}
    >
      <PrecisionManufacturingOutlined sx={{ fontSize: size * 0.5 }} />
    </Avatar>
  );
}
