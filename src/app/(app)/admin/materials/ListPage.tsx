'use client';
import { LookupTable } from '@/components/lookups/LookupTable';
import { MATERIAL_UNITS } from '@/lib/suppliers';
import { t } from '@/lib/strings/en';
import {
  createMaterialAction,
  deleteMaterialAction,
  listMaterialAction,
  updateMaterialAction,
} from './actions';

const ACTIONS = {
  list: listMaterialAction,
  create: createMaterialAction,
  update: updateMaterialAction,
  remove: deleteMaterialAction,
};

const CHOICE = {
  label: t.materials.unit,
  help: t.materials.unitHelp,
  options: MATERIAL_UNITS.map((u) => ({ value: u, label: t.units[u] ?? u })),
};

export function MaterialListPage() {
  return <LookupTable strings={t.materials} actions={ACTIONS} choice={CHOICE} />;
}
