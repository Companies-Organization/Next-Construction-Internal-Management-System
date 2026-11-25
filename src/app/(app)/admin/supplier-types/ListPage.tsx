'use client';
import { LookupTable } from '@/components/lookups/LookupTable';
import { t } from '@/lib/strings/en';
import {
  createSupplierTypeAction,
  deleteSupplierTypeAction,
  listSupplierTypeAction,
  updateSupplierTypeAction,
} from './actions';

const ACTIONS = {
  list: listSupplierTypeAction,
  create: createSupplierTypeAction,
  update: updateSupplierTypeAction,
  remove: deleteSupplierTypeAction,
};

export function SupplierTypeListPage() {
  return <LookupTable strings={t.supplierTypes} actions={ACTIONS} />;
}
