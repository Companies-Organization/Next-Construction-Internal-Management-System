import CheckCircle from '@mui/icons-material/CheckCircle';
import RadioButtonUnchecked from '@mui/icons-material/RadioButtonUnchecked';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import { formatDate } from '@/lib/format';
import type { DayPanel, PlanTaskCore } from '@/lib/site-plan';
import { t } from '@/lib/strings/en';

const P = t.sitePlan.panel;

function Column({ title, date, tasks }: { title: string; date: string; tasks: PlanTaskCore[] }) {
  return (
    <Box sx={{ p: 2 }}>
      <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 600 }}>
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        {formatDate(date)}
      </Typography>
      {tasks.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          {P.nothing}
        </Typography>
      ) : (
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1 }}>
          {tasks.map((task) => (
            <Box component="li" key={task.id} sx={{ display: 'flex', gap: 1, alignItems: 'start' }}>
              {task.done ? (
                <CheckCircle fontSize="small" color="success" titleAccess={t.sitePlan.done} />
              ) : (
                <RadioButtonUnchecked
                  fontSize="small"
                  color="disabled"
                  titleAccess={t.sitePlan.notDone}
                />
              )}
              <Typography variant="body2">{task.title}</Typography>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}

/** Yesterday, today and tomorrow side by side: what was planned, and what is done. */
export function PlanDayPanel({ panel }: { panel: DayPanel<PlanTaskCore> }) {
  return (
    <Card
      component="section"
      aria-label={P.title}
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
        '& > * + *': { borderTop: { xs: 1, md: 0 }, borderLeft: { md: 1 }, borderColor: 'divider' },
      }}
    >
      <Column title={P.yesterday} date={panel.dates.yesterday} tasks={panel.yesterday} />
      <Column title={P.today} date={panel.dates.today} tasks={panel.today} />
      <Column title={P.tomorrow} date={panel.dates.tomorrow} tasks={panel.tomorrow} />
    </Card>
  );
}
