'use client';
import GridViewRounded from '@mui/icons-material/GridViewRounded';
import BottomNavigation from '@mui/material/BottomNavigation';
import BottomNavigationAction from '@mui/material/BottomNavigationAction';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Drawer from '@mui/material/Drawer';
import GlobalStyles from '@mui/material/GlobalStyles';
import Typography from '@mui/material/Typography';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { bottomNav, isNavItemActive, type NavIcon, type NavItem, type NavSection } from '@/lib/nav';
import { t } from '@/lib/strings/en';

const BAR_HEIGHT = 64;
const MORE = 'more';

const barLabel = (item: NavItem) => (item.href === '/dashboard' ? t.nav.home : item.label);

const actionSx = {
  minWidth: 0,
  px: 0.25,
  color: 'text.secondary',
  '&.Mui-selected': { color: 'primary.dark' },
  '& .MuiBottomNavigationAction-label, & .MuiBottomNavigationAction-label.Mui-selected': {
    fontSize: '0.6875rem',
    maxWidth: '100%',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
} as const;

/**
 * The phone menu (below 600px): the daily pages in a bar at the bottom, the rest in a sheet
 * behind "More". Sets --bottom-bar so sticky bars and toasts can sit above it.
 */
export function BottomNav({
  sections,
  pathname,
  icons,
}: {
  sections: NavSection[];
  pathname: string;
  icons: Record<NavIcon, ReactNode>;
}) {
  const [open, setOpen] = useState(false);
  const { bar, more } = bottomNav(sections);
  if (bar.length === 0) return null;

  const current =
    bar.find((i) => isNavItemActive(i, pathname))?.href ??
    (more.some((s) => s.items.some((i) => isNavItemActive(i, pathname))) ? MORE : false);

  return (
    <Box sx={{ display: { xs: 'block', sm: 'none' } }}>
      <GlobalStyles
        styles={{
          '@media (max-width: 599.95px)': {
            ':root': { '--bottom-bar': `calc(${BAR_HEIGHT}px + env(safe-area-inset-bottom))` },
          },
        }}
      />
      <Box
        component="nav"
        aria-label={t.nav.bottomMenu}
        sx={{
          position: 'fixed',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: (th) => th.zIndex.appBar,
          bgcolor: 'background.paper',
          borderTop: 1,
          borderColor: 'divider',
          pb: 'env(safe-area-inset-bottom)',
        }}
      >
        <BottomNavigation showLabels value={current} sx={{ height: BAR_HEIGHT - 1 }}>
          {bar.map((item) => (
            <BottomNavigationAction
              key={item.href}
              value={item.href}
              label={barLabel(item)}
              icon={icons[item.icon]}
              component={Link}
              href={item.href}
              aria-current={current === item.href ? 'page' : undefined}
              sx={actionSx}
            />
          ))}
          {more.length > 0 ? (
            <BottomNavigationAction
              value={MORE}
              label={t.nav.more}
              icon={<GridViewRounded fontSize="small" />}
              onClick={() => setOpen(true)}
              aria-haspopup="dialog"
              sx={actionSx}
            />
          ) : null}
        </BottomNavigation>
      </Box>
      <Drawer
        anchor="bottom"
        open={open}
        onClose={() => setOpen(false)}
        slotProps={{
          paper: {
            role: 'dialog',
            'aria-label': t.nav.more,
            sx: { borderRadius: '20px 20px 0 0', maxHeight: '80dvh', px: 2, pb: 2 },
          },
        }}
      >
        <Box
          aria-hidden
          sx={{ width: 36, height: 4, borderRadius: 2, bgcolor: 'divider', mx: 'auto', my: 1 }}
        />
        {more.map((section, i) => (
          <Box key={section.label ?? i} sx={{ mt: 1 }}>
            {section.label ? (
              <Typography
                variant="caption"
                component="p"
                sx={{ color: 'text.secondary', mb: 0.75 }}
              >
                {section.label}
              </Typography>
            ) : null}
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0.75 }}>
              {section.items.map((item) => {
                const active = isNavItemActive(item, pathname);
                return (
                  <ButtonBase
                    key={item.href}
                    component={Link}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    sx={{
                      flexDirection: 'column',
                      justifyContent: 'flex-start',
                      gap: 0.5,
                      minHeight: 68,
                      px: 0.5,
                      py: 1,
                      borderRadius: 3,
                      textAlign: 'center',
                      bgcolor: active ? 'primary.lighter' : 'grey50',
                      color: active ? 'primary.dark' : 'text.primary',
                    }}
                  >
                    <Box sx={{ color: 'primary.main', display: 'flex' }}>{icons[item.icon]}</Box>
                    <Typography
                      component="span"
                      sx={{
                        fontSize: '0.6875rem',
                        lineHeight: 1.25,
                        fontWeight: active ? 600 : 400,
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {item.label}
                    </Typography>
                  </ButtonBase>
                );
              })}
            </Box>
          </Box>
        ))}
      </Drawer>
    </Box>
  );
}
