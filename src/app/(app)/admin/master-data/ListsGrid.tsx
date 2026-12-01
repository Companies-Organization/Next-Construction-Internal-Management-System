'use client';
import AssignmentOutlined from '@mui/icons-material/AssignmentOutlined';
import ChevronRight from '@mui/icons-material/ChevronRight';
import ConstructionOutlined from '@mui/icons-material/ConstructionOutlined';
import EngineeringOutlined from '@mui/icons-material/EngineeringOutlined';
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined';
import LocalShippingOutlined from '@mui/icons-material/LocalShippingOutlined';
import PrecisionManufacturingOutlined from '@mui/icons-material/PrecisionManufacturingOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import Typography from '@mui/material/Typography';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { LISTS, type ListIcon } from '@/lib/nav';
import { t } from '@/lib/strings/en';
import type { ListCounts } from '@/server/services/lists.service';

const S = t.lists;

const ICONS: Record<ListIcon, ReactNode> = {
  employeeTypes: <EngineeringOutlined />,
  siteWorkTypes: <ConstructionOutlined />,
  machineCategories: <PrecisionManufacturingOutlined />,
  supplierTypes: <LocalShippingOutlined />,
  materials: <Inventory2Outlined />,
  contractTypes: <AssignmentOutlined />,
  expenseTypes: <ReceiptLongOutlined />,
};

/** The seven lookup lists as cards, each with its item count. */
export function ListsGrid({ counts }: { counts: ListCounts }) {
  return (
    <Box
      component="ul"
      sx={{
        listStyle: 'none',
        m: 0,
        p: 0,
        display: 'grid',
        gap: 2,
        gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: '1fr 1fr 1fr' },
      }}
    >
      {LISTS.map((l) => {
        const c = counts[l.icon];
        return (
          <Box component="li" key={l.href}>
            <Card sx={{ height: '100%' }}>
              <CardActionArea
                component={Link}
                href={l.href}
                aria-label={S.open(l.label)}
                sx={{ height: '100%', p: 2.5, display: 'flex', alignItems: 'flex-start', gap: 2 }}
              >
                <Box
                  aria-hidden
                  sx={{
                    width: 44,
                    height: 44,
                    borderRadius: 2,
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                    bgcolor: 'primary.lighter',
                    color: 'primary.main',
                  }}
                >
                  {ICONS[l.icon]}
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="subtitle1" component="h2">
                    {l.label}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                    {S.about[l.icon]}
                  </Typography>
                  <Typography variant="body2" sx={{ mt: 1.5, fontWeight: 500 }}>
                    {S.count(c?.total ?? 0)}
                    {c && c.inUse !== c.total ? (
                      <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>
                        {' · '}
                        {S.inUse(c.inUse)}
                      </Box>
                    ) : null}
                  </Typography>
                </Box>
                <ChevronRight aria-hidden sx={{ color: 'text.secondary', alignSelf: 'center' }} />
              </CardActionArea>
            </Card>
          </Box>
        );
      })}
    </Box>
  );
}
