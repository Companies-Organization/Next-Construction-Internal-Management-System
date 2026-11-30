'use client';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useWatch, type Control } from 'react-hook-form';
import { MoneyText } from '@/components/MoneyText';
import { previewTotals } from '@/lib/documents';
import { subMoney } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import type { UpdateDocumentInput } from '@/lib/validation/document';

const S = t.documents.f;

/** Subtotal, discount, VAT and total, worked out as the lines are typed. */
export function DocumentTotals({ control }: { control: Control<UpdateDocumentInput> }) {
  const [lines, discount, vatPercent] = useWatch({
    control,
    name: ['lines', 'discount', 'vatPercent'],
  });
  const r = previewTotals(lines ?? [], discount ?? undefined, vatPercent ?? undefined);
  const row = (label: string, value: string, bold = false) => (
    <Box
      sx={{
        display: 'flex',
        justifyContent: 'space-between',
        gap: 3,
        fontWeight: bold ? 600 : 400,
      }}
    >
      <Typography component="span" sx={{ fontWeight: 'inherit' }}>
        {label}
      </Typography>
      <Typography component="span" sx={{ fontWeight: 'inherit' }}>
        <MoneyText value={value} />
      </Typography>
    </Box>
  );
  return (
    <Box className="span-all" sx={{ display: 'grid', gap: 0.5, justifySelf: 'end', minWidth: 280 }}>
      {r.ok ? (
        <>
          {row(S.subtotal, r.subtotal)}
          {row(S.discount, r.discount)}
          {row(S.afterDiscount, subMoney(r.subtotal, r.discount))}
          {row(S.vat, r.vatAmount)}
          {row(S.total, r.total, true)}
        </>
      ) : (
        <Typography color="error.main" role="alert">
          {r.message}
        </Typography>
      )}
    </Box>
  );
}
