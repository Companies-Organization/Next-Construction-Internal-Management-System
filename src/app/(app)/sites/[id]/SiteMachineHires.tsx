'use client';
import Add from '@mui/icons-material/Add';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { HireList } from '@/components/machines/HireList';
import { MachineHireDialog } from '@/components/machines/MachineHireDialog';
import { CardTitle } from '@/components/payroll/ui';
import { t } from '@/lib/strings/en';
import type { HireRow } from '@/server/services/machine-hire.service';

const C = t.machineHires.card;

/** Rented machines on this site: cost so far, owed and where each one stands. */
export function SiteMachineHires({
  siteId,
  hires,
  canRecord,
}: {
  siteId: string;
  hires: HireRow[];
  canRecord: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <CardTitle
        title={`${C.title} (${hires.length})`}
        actions={
          canRecord ? (
            <Button variant="outlined" startIcon={<Add />} onClick={() => setOpen(true)}>
              {C.record}
            </Button>
          ) : undefined
        }
      />
      <HireList hires={hires} show="supplier" emptyText={C.empty} />
      {open ? (
        <MachineHireDialog
          siteId={siteId}
          onClose={() => setOpen(false)}
          onSaved={(id) => {
            setOpen(false);
            router.push(`/machine-hires/${id}`);
          }}
        />
      ) : null}
    </Card>
  );
}
