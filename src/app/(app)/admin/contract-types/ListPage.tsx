'use client';
import { LookupTable } from '@/components/lookups/LookupTable';
import { t } from '@/lib/strings/en';
import {
  createContractTypeAction,
  deleteContractTypeAction,
  listContractTypeAction,
  updateContractTypeAction,
} from './actions';

const ACTIONS = {
  list: listContractTypeAction,
  create: createContractTypeAction,
  update: updateContractTypeAction,
  remove: deleteContractTypeAction,
};

export function ContractTypeListPage() {
  return <LookupTable strings={t.contractTypes} actions={ACTIONS} flag={t.contractTypes.flag} />;
}
