'use client';
import Add from '@mui/icons-material/Add';
import Button from '@mui/material/Button';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { LinkButton } from '@/components/LinkButton';
import { MachineHireDialog } from '@/components/machines/MachineHireDialog';
import { RentedMachinesTable } from '@/components/machines/RentedMachinesTable';
import { t } from '@/lib/strings/en';
import { MachinesTable } from './MachinesTable';

const M = t.machines;
const H = t.machineHires;
export type MachinesTab = 'own' | 'rented';

/** Machinery: our own machines, and the machines we rent (with the days they worked). */
export function MachinesHome({
  initialTab,
  categories,
  sites,
  suppliers,
}: {
  initialTab: MachinesTab;
  categories: { value: string; label: string }[];
  sites: { value: string; label: string }[];
  suppliers: { value: string; label: string }[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<MachinesTab>(initialTab);
  const [recording, setRecording] = useState(false);
  const [reload, setReload] = useState(0);

  const change = (next: MachinesTab) => {
    setTab(next);
    router.replace(next === 'rented' ? '/machines?tab=rented' : '/machines', { scroll: false });
  };

  return (
    <>
      <PageHeader
        hideSubtitleOnPhone
        title={M.title}
        subtitle={tab === 'rented' ? H.subtitle : M.subtitle}
        actions={
          tab === 'rented' ? (
            <Button variant="contained" startIcon={<Add />} onClick={() => setRecording(true)}>
              {H.add}
            </Button>
          ) : (
            <LinkButton href="/machines/new" variant="contained" startIcon={<Add />}>
              {M.add}
            </LinkButton>
          )
        }
      />
      <Tabs
        value={tab}
        onChange={(_e, v: MachinesTab) => change(v)}
        sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
      >
        <Tab value="own" label={H.ownTab} />
        <Tab value="rented" label={H.tab} />
      </Tabs>
      {tab === 'own' ? (
        <MachinesTable categories={categories} sites={sites} />
      ) : (
        <RentedMachinesTable suppliers={suppliers} sites={sites} reloadKey={reload} />
      )}
      {recording ? (
        <MachineHireDialog
          onClose={() => setRecording(false)}
          onSaved={(id) => {
            setRecording(false);
            setReload((k) => k + 1);
            router.push(`/machine-hires/${id}`);
          }}
        />
      ) : null}
    </>
  );
}
