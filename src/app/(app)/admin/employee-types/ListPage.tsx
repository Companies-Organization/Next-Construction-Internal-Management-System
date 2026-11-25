'use client';
import { LookupTable } from '@/components/lookups/LookupTable';
import { t } from '@/lib/strings/en';
import {
  createEmployeeTypeAction,
  deleteEmployeeTypeAction,
  listEmployeeTypeAction,
  updateEmployeeTypeAction,
} from './actions';

const ACTIONS = {
  list: listEmployeeTypeAction,
  create: createEmployeeTypeAction,
  update: updateEmployeeTypeAction,
  remove: deleteEmployeeTypeAction,
};

export function EmployeeTypeListPage() {
  return <LookupTable strings={t.employeeTypes} actions={ACTIONS} />;
}
