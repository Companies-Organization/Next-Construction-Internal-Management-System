'use client';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import { EmptyState } from '@/components/feedback/EmptyState';
import { t } from '@/lib/strings/en';
import type { AssignmentRow } from '@/server/services/workforce.service';
import { AssignmentTable, useAssignmentActions } from './SiteWorkers';

/** An employee's site history (every assignment, newest first). */
export function EmployeeSites({ assignments }: { assignments: AssignmentRow[] }) {
  const actions = useAssignmentActions();
  return (
    <Card>
      <Box sx={{ px: 2.5, py: 1.75, borderBottom: 1, borderColor: 'divider' }}>
        <Typography variant="h6" component="h2">
          {t.workforce.employee.sitesTitle} ({assignments.length})
        </Typography>
      </Box>
      {assignments.length ? (
        <AssignmentTable rows={assignments} mode="employee" {...actions} />
      ) : (
        <EmptyState title={t.workforce.employee.sitesEmpty} />
      )}
      {actions.dialog}
    </Card>
  );
}
