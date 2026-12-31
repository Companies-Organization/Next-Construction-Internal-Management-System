'use client';
import Add from '@mui/icons-material/Add';
import Button from '@mui/material/Button';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { DeliveriesTable } from '@/components/suppliers/DeliveriesTable';
import { DeliveryDialog } from '@/components/suppliers/DeliveryDialog';
import { t } from '@/lib/strings/en';

const DL = t.deliveries;

export function DeliveriesPage({
  suppliers,
  sites,
}: {
  suppliers: { value: string; label: string }[];
  sites: { value: string; label: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <PageHeader
        hideSubtitleOnPhone
        title={DL.title}
        subtitle={DL.subtitle}
        actions={
          <Button variant="contained" startIcon={<Add />} onClick={() => setOpen(true)}>
            {DL.add}
          </Button>
        }
      />
      <DeliveriesTable suppliers={suppliers} sites={sites} />
      {open ? (
        <DeliveryDialog
          onClose={() => setOpen(false)}
          onSaved={(id) => {
            setOpen(false);
            router.push(`/deliveries/${id}`);
          }}
        />
      ) : null}
    </>
  );
}
