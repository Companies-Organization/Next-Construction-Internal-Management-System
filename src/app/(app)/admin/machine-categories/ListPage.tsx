'use client';
import { LookupTable } from '@/components/lookups/LookupTable';
import { t } from '@/lib/strings/en';
import {
  createMachineCategoryAction,
  deleteMachineCategoryAction,
  listMachineCategoryAction,
  updateMachineCategoryAction,
} from './actions';

const ACTIONS = {
  list: listMachineCategoryAction,
  create: createMachineCategoryAction,
  update: updateMachineCategoryAction,
  remove: deleteMachineCategoryAction,
};

export function MachineCategoryListPage() {
  return <LookupTable strings={t.machineCategories} actions={ACTIONS} />;
}
