'use client';
import { LookupTable } from '@/components/lookups/LookupTable';
import { t } from '@/lib/strings/en';
import {
  createExpenseTypeAction,
  deleteExpenseTypeAction,
  listExpenseTypeAction,
  updateExpenseTypeAction,
} from './actions';

const ACTIONS = {
  list: listExpenseTypeAction,
  create: createExpenseTypeAction,
  update: updateExpenseTypeAction,
  remove: deleteExpenseTypeAction,
};

export function ExpenseTypeListPage() {
  return <LookupTable strings={t.expenseTypes} actions={ACTIONS} />;
}
