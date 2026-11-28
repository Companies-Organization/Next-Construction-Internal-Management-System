import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { StatusChip } from '@/components/feedback/StatusChip';
import { formatDate } from '@/lib/format';
import type { PlanTaskCore, PlanWeek } from '@/lib/site-plan';
import { t } from '@/lib/strings/en';

const P = t.sitePlan;

/** The plan week by week; a task that spans weeks is listed in each. `extra` adds buttons. */
export function PlanWeeks<T extends PlanTaskCore>({
  weeks,
  extra,
}: {
  weeks: PlanWeek<T>[];
  extra?: (task: T) => ReactNode;
}) {
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {weeks.map((w) => (
        <Card component="section" key={w.week} aria-labelledby={`week-${w.week}`}>
          <Box
            sx={{
              px: 2.5,
              py: 1.5,
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              flexWrap: 'wrap',
              borderBottom: 1,
              borderColor: 'divider',
              bgcolor: w.current ? 'primary.lighter' : undefined,
            }}
          >
            <Typography id={`week-${w.week}`} variant="h6" component="h3">
              {P.week(w.week, formatDate(w.from), formatDate(w.to))}
            </Typography>
            {w.current ? <Chip size="small" color="primary" label={P.thisWeek} /> : null}
          </Box>
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {w.tasks.map((task) => (
              <Box
                component="li"
                key={task.id}
                sx={{
                  px: 2.5,
                  py: 1.5,
                  display: 'flex',
                  gap: 2,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  borderTop: 1,
                  borderColor: 'divider',
                  '&:first-of-type': { borderTop: 0 },
                }}
              >
                <Box sx={{ flex: '1 1 260px', minWidth: 0 }}>
                  <Typography variant="body2" color="text.secondary">
                    {P.dateRange(formatDate(task.startDate), formatDate(task.endDate))}
                  </Typography>
                  <Typography sx={{ fontWeight: 500 }}>{task.title}</Typography>
                  {task.details ? (
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ whiteSpace: 'pre-wrap' }}
                    >
                      {task.details}
                    </Typography>
                  ) : null}
                </Box>
                <StatusChip
                  label={task.done ? P.done : P.notDone}
                  tone={task.done ? 'success' : 'neutral'}
                />
                {extra ? extra(task) : null}
              </Box>
            ))}
          </Box>
        </Card>
      ))}
    </Box>
  );
}
