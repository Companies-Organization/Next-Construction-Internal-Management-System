import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { siteHires } from '@/server/services/machine-hire.service';
import { listMachines } from '@/server/services/machine.service';
import { siteCosts } from '@/server/services/site-costs.service';
import { expenseFormOptions, siteExpenseTotals } from '@/server/services/site-expense.service';
import { colomboToday } from '@/lib/site-plan';
import { listPlanTasks } from '@/server/services/site-plan.service';
import { listProgress } from '@/server/services/site-progress.service';
import { getSite, getSiteHistory } from '@/server/services/site.service';
import { assignableEmployees, listSiteAssignments } from '@/server/services/workforce.service';
import { SiteDetailView } from './SiteDetailView';

export const metadata: Metadata = { title: 'Site' };

export default async function SitePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageRole(['ADMIN']);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const ds = await getDataSource();
  const [
    site,
    history,
    machines,
    assignments,
    employees,
    costs,
    hires,
    planTasks,
    progress,
    expenseTotals,
    expenseTypes,
  ] = await Promise.all([
    getSite(ds, id),
    getSiteHistory(ds, id),
    listMachines(
      ds,
      { pageIndex: 0, pageSize: 500, sorting: [{ id: 'name', desc: false }] },
      { siteId: id },
    ),
    listSiteAssignments(ds, id),
    assignableEmployees(ds),
    siteCosts(ds, [id]),
    siteHires(ds, id),
    listPlanTasks(ds, id),
    listProgress(ds, id),
    siteExpenseTotals(ds, id),
    expenseFormOptions(ds, null, true),
  ]);
  if (!site) notFound();
  return (
    <SiteDetailView
      site={site}
      history={history}
      machines={machines.rows}
      assignments={assignments}
      employees={employees}
      costs={costs.get(id)!}
      hires={hires}
      planTasks={planTasks}
      progress={progress}
      expenseTotals={expenseTotals}
      expenseTypeOptions={expenseTypes.types}
      today={colomboToday()}
    />
  );
}
