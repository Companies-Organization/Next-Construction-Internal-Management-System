/**
 * "No meter" with a reading still typed is refused ("Choose hours or km first"), so the
 * reading field must stay on screen to show that message and to be cleared.
 */
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { t } from '@/lib/strings/en';
import { MachineForm } from './MachineForm';

vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));
vi.mock('./actions', () => ({}));
vi.mock('@/components/feedback/NotifyProvider', () => ({ useNotify: () => ({}) }));
vi.mock('@/components/feedback/ConfirmProvider', () => ({ useConfirm: () => vi.fn() }));

/** The edit form of a saved machine, with only the fields the check needs. */
function render(meterUnit: string, meterReading: string | null): string {
  const props: object = {
    machine: { id: '22222222-2222-4222-8222-222222222222', meterUnit, meterReading },
    options: { categories: [], sites: [], allSites: [], employees: [] },
  };
  return renderToStaticMarkup(
    createElement(
      LocalizationProvider,
      { dateAdapter: AdapterDayjs },
      createElement(MachineForm as ComponentType<object>, props),
    ),
  );
}

const READING = t.machines.fields.meterReading;

describe('machine form meter reading field', () => {
  it('stays on screen when "No meter" is chosen but a reading is still there', () => {
    expect(render('NONE', '50')).toContain(READING);
  });

  it('is hidden when there is no meter and no reading', () => {
    expect(render('NONE', null)).not.toContain(READING);
  });

  it('is shown for a machine with a meter, with or without a reading', () => {
    expect(render('HOURS', null)).toContain(READING);
    expect(render('KM', '50')).toContain(READING);
  });
});
