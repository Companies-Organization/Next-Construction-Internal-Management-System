import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Image from 'next/image';

/**
 * Logo mark + word mark in the brand colours. The word mark is set in type
 * (the supplied artwork misspells "CONSTRUCTION").
 */
export function BrandMark({ size = 36, showText = true }: { size?: number; showText?: boolean }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
      <Image
        src="/brand/mark.png"
        alt=""
        aria-hidden
        width={Math.round(size * 0.89)}
        height={size}
        priority
      />
      {showText ? (
        <Box sx={{ lineHeight: 1, minWidth: 0, whiteSpace: 'nowrap' }}>
          <Typography
            component="span"
            sx={{
              display: 'block',
              fontWeight: 700,
              fontSize: size * 0.52,
              letterSpacing: '0.04em',
              lineHeight: 1,
            }}
          >
            <Box component="span" sx={{ color: 'brandInk' }}>
              NE
            </Box>
            <Box component="span" sx={{ color: 'primary.main' }}>
              XT
            </Box>
          </Typography>
          <Typography
            component="span"
            sx={{
              display: 'block',
              fontWeight: 600,
              fontSize: size * 0.2,
              letterSpacing: '0.18em',
              color: 'primary.main',
              mt: 0.4,
            }}
          >
            CONSTRUCTION
          </Typography>
        </Box>
      ) : null}
    </Box>
  );
}
