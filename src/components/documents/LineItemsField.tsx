'use client';
import Add from '@mui/icons-material/Add';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useFieldArray, useWatch, type Control } from 'react-hook-form';
import { FormMoneyField } from '@/components/form/more-fields';
import { FormTextField } from '@/components/form/fields';
import { MoneyText } from '@/components/MoneyText';
import { lineAmount, MAX_LINES } from '@/lib/documents';
import { t } from '@/lib/strings/en';
import type { UpdateDocumentInput } from '@/lib/validation/document';

const S = t.documents;
const EMPTY_LINE = { description: '', quantity: '', unit: '', rate: '' };
const NUMBER = /^\d+(\.\d+)?$/;

/** Quantity × rate for a line being typed; half-typed numbers count as zero. */
const amountOf = (quantity?: string, rate?: string): string =>
  lineAmount(
    quantity && NUMBER.test(quantity.trim()) ? quantity.trim() : '0',
    rate && NUMBER.test(rate.trim()) ? rate.trim() : '0',
  );

/** The items of a document: description, quantity, unit, rate and the amount worked out. */
export function LineItemsField({
  control,
  minLines,
  error,
}: {
  control: Control<UpdateDocumentInput>;
  /** A proposal may have no lines; a quotation or an invoice needs one. */
  minLines: number;
  error?: string;
}) {
  const lines = useFieldArray({ control, name: 'lines' });
  const values = useWatch({ control, name: 'lines' }) ?? [];

  return (
    <Box className="span-all" sx={{ display: 'grid', gap: 2 }}>
      {lines.fields.length === 0 ? (
        <Typography color="text.secondary">{S.noLinesProposal}</Typography>
      ) : null}
      {lines.fields.map((f, i) => (
        <Box
          key={f.id}
          role="group"
          aria-label={`${S.sections.lines} ${i + 1}`}
          sx={{
            display: 'grid',
            gap: 1.5,
            alignItems: 'start',
            gridTemplateColumns: { xs: '1fr 1fr', md: '3fr 1fr 1fr 1.4fr 1.2fr auto' },
            pb: { xs: 1.5, md: 0 },
            borderBottom: { xs: 1, md: 0 },
            borderColor: 'divider',
          }}
        >
          <Box sx={{ gridColumn: { xs: '1 / -1', md: 'auto' } }}>
            <FormTextField
              control={control}
              name={`lines.${i}.description`}
              label={S.f.description}
              required
            />
          </Box>
          <FormTextField
            control={control}
            name={`lines.${i}.quantity`}
            label={S.f.quantity}
            required
            inputMode="decimal"
          />
          <FormTextField
            control={control}
            name={`lines.${i}.unit`}
            label={S.f.unit}
            placeholder={S.unitPlaceholder}
          />
          <FormMoneyField control={control} name={`lines.${i}.rate`} label={S.f.rate} required />
          <Box>
            <Typography variant="body2" sx={{ mb: 0.75, fontWeight: 500 }}>
              {S.f.amount}
            </Typography>
            <Typography sx={{ py: 1.1 }}>
              <MoneyText value={amountOf(values[i]?.quantity, values[i]?.rate)} />
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', pt: { xs: 0, md: 3.5 } }}>
            <Tooltip title={t.common.moveUp}>
              <span>
                <IconButton
                  aria-label={`${t.common.moveUp} ${i + 1}`}
                  onClick={() => lines.move(i, i - 1)}
                  disabled={i === 0}
                >
                  <ArrowUpward fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title={t.common.moveDown}>
              <span>
                <IconButton
                  aria-label={`${t.common.moveDown} ${i + 1}`}
                  onClick={() => lines.move(i, i + 1)}
                  disabled={i === lines.fields.length - 1}
                >
                  <ArrowDownward fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title={S.removeLine}>
              <span>
                <IconButton
                  aria-label={`${S.removeLine} ${i + 1}`}
                  onClick={() => lines.remove(i)}
                  disabled={lines.fields.length <= minLines}
                >
                  <DeleteOutline />
                </IconButton>
              </span>
            </Tooltip>
          </Box>
        </Box>
      ))}
      {error ? (
        <Typography variant="body2" color="error.main" role="alert">
          {error}
        </Typography>
      ) : null}
      <Box>
        <Button
          startIcon={<Add />}
          onClick={() => lines.append(EMPTY_LINE)}
          disabled={lines.fields.length >= MAX_LINES}
        >
          {S.addLine}
        </Button>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {S.linesHint}
        </Typography>
      </Box>
    </Box>
  );
}
