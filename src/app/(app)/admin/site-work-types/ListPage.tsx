'use client';
import { LookupTable } from '@/components/lookups/LookupTable';
import { t } from '@/lib/strings/en';
import {
  createSiteWorkTypeAction,
  deleteSiteWorkTypeAction,
  listSiteWorkTypeAction,
  updateSiteWorkTypeAction,
} from './actions';

const ACTIONS = {
  list: listSiteWorkTypeAction,
  create: createSiteWorkTypeAction,
  update: updateSiteWorkTypeAction,
  remove: deleteSiteWorkTypeAction,
};

export function SiteWorkTypeListPage() {
  return <LookupTable strings={t.siteWorkTypes} actions={ACTIONS} />;
}
