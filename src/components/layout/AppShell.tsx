'use client';
import { SessionKeeper } from '@/components/auth/SessionKeeper';
import BadgeOutlined from '@mui/icons-material/BadgeOutlined';
import EventAvailableOutlined from '@mui/icons-material/EventAvailableOutlined';
import LocalShippingOutlined from '@mui/icons-material/LocalShippingOutlined';
import PaymentsOutlined from '@mui/icons-material/PaymentsOutlined';
import StorefrontOutlined from '@mui/icons-material/StorefrontOutlined';
import CategoryOutlined from '@mui/icons-material/CategoryOutlined';
import HandshakeOutlined from '@mui/icons-material/HandshakeOutlined';
import HomeWorkOutlined from '@mui/icons-material/HomeWorkOutlined';
import PrecisionManufacturingOutlined from '@mui/icons-material/PrecisionManufacturingOutlined';
import DashboardOutlined from '@mui/icons-material/DashboardOutlined';
import KeyboardArrowDown from '@mui/icons-material/KeyboardArrowDown';
import DevicesOutlined from '@mui/icons-material/DevicesOutlined';
import KeyOutlined from '@mui/icons-material/KeyOutlined';
import ShieldOutlined from '@mui/icons-material/ShieldOutlined';
import LogoutOutlined from '@mui/icons-material/LogoutOutlined';
import MenuIcon from '@mui/icons-material/Menu';
import NavigateNext from '@mui/icons-material/NavigateNext';
import PeopleAltOutlined from '@mui/icons-material/PeopleAltOutlined';
import ViewSidebarOutlined from '@mui/icons-material/ViewSidebarOutlined';
import AppBar from '@mui/material/AppBar';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import ButtonBase from '@mui/material/ButtonBase';
import Divider from '@mui/material/Divider';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import MuiLink from '@mui/material/Link';
import Toolbar from '@mui/material/Toolbar';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { ROLE_LABELS, type Role } from '@/lib/auth/roles';
import { breadcrumbFor, navForRole, type NavIcon } from '@/lib/nav';
import { t } from '@/lib/strings/en';
import { SIDEBAR_COOKIE } from '@/lib/ui-prefs';
import {
  CONTENT_MAX_WIDTH,
  HEADER_HEIGHT,
  SIDEBAR_COLLAPSED_WIDTH,
  SIDEBAR_WIDTH,
} from '@/theme/theme';
import { BrandMark } from './BrandMark';

const ICONS: Record<NavIcon, ReactNode> = {
  dashboard: <DashboardOutlined fontSize="small" />,
  users: <PeopleAltOutlined fontSize="small" />,
  employees: <BadgeOutlined fontSize="small" />,
  clients: <HandshakeOutlined fontSize="small" />,
  sites: <HomeWorkOutlined fontSize="small" />,
  machines: <PrecisionManufacturingOutlined fontSize="small" />,
  attendance: <EventAvailableOutlined fontSize="small" />,
  payroll: <PaymentsOutlined fontSize="small" />,
  suppliers: <StorefrontOutlined fontSize="small" />,
  deliveries: <LocalShippingOutlined fontSize="small" />,
  security: <ShieldOutlined fontSize="small" />,
  types: <CategoryOutlined fontSize="small" />,
};

interface AppShellProps {
  user: { fullName: string; username: string; role: Role; mustChangePassword: boolean };
  initialCollapsed: boolean;
  logoutAction: () => Promise<void>;
  children: ReactNode;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

export function AppShell({ user, initialCollapsed, logoutAction, children }: AppShellProps) {
  const theme = useTheme();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? '1' : '0'}; path=/; max-age=31536000; samesite=lax`;
  };

  const width = collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_WIDTH;
  // While a password change is pending, nothing else is reachable.
  const sections = user.mustChangePassword ? [] : navForRole(user.role);
  const crumbs = breadcrumbFor(pathname);

  const drawerContent = (mini: boolean, desktop: boolean) => (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Box
        sx={{
          height: HEADER_HEIGHT,
          px: mini ? 1 : 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: mini ? 'center' : 'space-between',
          flexShrink: 0,
        }}
      >
        <BrandMark size={34} showText={!mini} />
        {desktop && !mini ? (
          <IconButton
            onClick={toggleCollapsed}
            aria-label={t.nav.collapse}
            sx={{ border: 1, borderColor: 'divider', width: 34, height: 34 }}
          >
            <ViewSidebarOutlined sx={{ fontSize: 18, transform: 'scaleX(-1)' }} />
          </IconButton>
        ) : null}
      </Box>
      {desktop && mini ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', pb: 1.5 }}>
          <IconButton
            onClick={toggleCollapsed}
            aria-label={t.nav.expand}
            sx={{ border: 1, borderColor: 'divider', width: 34, height: 34 }}
          >
            <ViewSidebarOutlined sx={{ fontSize: 18 }} />
          </IconButton>
        </Box>
      ) : null}
      <Box
        component="nav"
        aria-label="Main"
        sx={{ flex: 1, overflowY: 'auto', px: mini ? 1 : 1.5, pb: 2 }}
      >
        {sections.map((section, i) => (
          <Box key={section.label ?? i}>
            {i > 0 ? <Divider sx={{ my: 1.25, mx: mini ? 0.5 : 0.5 }} /> : null}
            {section.label && !mini ? (
              <Typography
                variant="caption"
                component="p"
                sx={{ color: 'text.secondary', px: 1, pt: i === 0 ? 0.5 : 0, pb: 0.75 }}
              >
                {section.label}
              </Typography>
            ) : null}
            <List disablePadding sx={{ display: 'grid', gap: 0.25 }}>
              {section.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const button = (
                  <ListItemButton
                    component={Link}
                    href={item.href}
                    selected={active}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setMobileOpen(false)}
                    sx={{
                      borderRadius: 2,
                      minHeight: 40,
                      px: 1.25,
                      gap: 1.25,
                      justifyContent: mini ? 'center' : 'flex-start',
                      color: 'text.primary',
                      '&:hover': { bgcolor: 'grey50' },
                      '&.Mui-selected, &.Mui-selected:hover': {
                        bgcolor: 'primary.lighter',
                        color: 'primary.dark',
                      },
                    }}
                  >
                    <ListItemIcon sx={{ color: active ? 'primary.main' : 'text.secondary' }}>
                      {ICONS[item.icon]}
                    </ListItemIcon>
                    {!mini ? (
                      <ListItemText
                        primary={item.label}
                        slotProps={{
                          primary: { sx: { fontSize: '0.875rem', fontWeight: active ? 500 : 400 } },
                        }}
                      />
                    ) : null}
                  </ListItemButton>
                );
                return mini ? (
                  <Tooltip key={item.href} title={item.label} placement="right">
                    {button}
                  </Tooltip>
                ) : (
                  <Box key={item.href}>{button}</Box>
                );
              })}
            </List>
          </Box>
        ))}
      </Box>
    </Box>
  );

  const paperSx = {
    width,
    borderRight: `1px solid ${theme.palette.divider}`,
    overflowX: 'hidden',
    transition: theme.transitions.create('width'),
  };

  return (
    <Box sx={{ display: 'flex', minHeight: '100dvh', bgcolor: 'background.default' }}>
      <SessionKeeper />
      {/* Keyboard users can jump past the menu straight to the page. */}
      <Box
        component="a"
        href="#main-content"
        sx={{
          position: 'fixed',
          left: 12,
          top: -48,
          zIndex: (th) => th.zIndex.modal + 1,
          px: 2,
          py: 1,
          borderRadius: 2,
          bgcolor: 'primary.main',
          color: 'primary.contrastText',
          fontWeight: 600,
          textDecoration: 'none',
          '&:focus': { top: 12 },
        }}
      >
        {t.common.skipToContent}
      </Box>
      <AppBar
        position="fixed"
        sx={{
          width: { md: `calc(100% - ${width}px)` },
          ml: { md: `${width}px` },
          bgcolor: 'background.paper',
          borderBottom: 1,
          borderColor: 'divider',
          transition: theme.transitions.create(['width', 'margin']),
        }}
      >
        <Toolbar sx={{ gap: 1.5, minHeight: { xs: HEADER_HEIGHT } }}>
          <IconButton
            edge="start"
            onClick={() => setMobileOpen(true)}
            aria-label={t.nav.openMenu}
            sx={{ display: { md: 'none' } }}
          >
            <MenuIcon />
          </IconButton>
          <Box sx={{ display: { xs: 'flex', md: 'none' } }}>
            <BrandMark size={28} showText={false} />
          </Box>
          <Breadcrumbs
            aria-label="Breadcrumb"
            separator={<NavigateNext sx={{ fontSize: 18 }} />}
            sx={{ display: { xs: 'none', sm: 'block' }, color: 'text.secondary' }}
          >
            {crumbs.map((c) =>
              c.href ? (
                <MuiLink
                  key={c.label}
                  component={Link}
                  href={c.href}
                  underline="hover"
                  color="text.secondary"
                >
                  {c.label}
                </MuiLink>
              ) : (
                <Typography key={c.label} variant="body1" color="text.primary" aria-current="page">
                  {c.label}
                </Typography>
              ),
            )}
          </Breadcrumbs>
          <Box sx={{ flex: 1 }} />
          <ButtonBase
            onClick={(e) => setMenuAnchor(e.currentTarget)}
            aria-label={t.nav.accountMenu}
            aria-haspopup="menu"
            sx={{ borderRadius: 2, px: 1, py: 0.5, gap: 1.25, textAlign: 'left' }}
          >
            <Avatar
              sx={{
                width: 36,
                height: 36,
                bgcolor: 'primary.lighter',
                color: 'primary.dark',
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              {initials(user.fullName)}
            </Avatar>
            <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
              <Typography variant="body1" sx={{ fontWeight: 500, lineHeight: 1.25 }}>
                {user.fullName}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {ROLE_LABELS[user.role]}
              </Typography>
            </Box>
            <KeyboardArrowDown
              fontSize="small"
              sx={{ color: 'text.secondary', display: { xs: 'none', sm: 'block' } }}
            />
          </ButtonBase>
          <Menu
            anchorEl={menuAnchor}
            open={!!menuAnchor}
            onClose={() => setMenuAnchor(null)}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            slotProps={{ paper: { sx: { minWidth: 220 } } }}
          >
            <Box sx={{ px: 1.5, py: 1 }}>
              <Typography variant="body1" sx={{ fontWeight: 500 }}>
                {user.fullName}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                @{user.username} · {ROLE_LABELS[user.role]}
              </Typography>
            </Box>
            <Divider sx={{ my: 0.5 }} />
            <MenuItem component={Link} href="/account/password" onClick={() => setMenuAnchor(null)}>
              <ListItemIcon>
                <KeyOutlined fontSize="small" />
              </ListItemIcon>
              {t.account.changePassword}
            </MenuItem>
            <MenuItem component={Link} href="/account/sessions" onClick={() => setMenuAnchor(null)}>
              <ListItemIcon>
                <DevicesOutlined fontSize="small" />
              </ListItemIcon>
              {t.account.sessions}
            </MenuItem>
            <MenuItem onClick={() => void logoutAction()} sx={{ color: 'error.main' }}>
              <ListItemIcon sx={{ color: 'inherit' }}>
                <LogoutOutlined fontSize="small" />
              </ListItemIcon>
              {t.auth.signOut}
            </MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>

      <Box
        component="aside"
        sx={{
          width: { md: width },
          flexShrink: { md: 0 },
          transition: theme.transitions.create('width'),
        }}
      >
        <Drawer
          variant="permanent"
          open
          sx={{ display: { xs: 'none', md: 'block' } }}
          slotProps={{ paper: { sx: paperSx } }}
        >
          {drawerContent(collapsed, true)}
        </Drawer>
        <Drawer
          variant="temporary"
          sx={{ display: { md: 'none' } }}
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          slotProps={{ paper: { sx: { width: SIDEBAR_WIDTH } } }}
        >
          {drawerContent(false, false)}
        </Drawer>
      </Box>

      <Box
        component="main"
        id="main-content"
        tabIndex={-1}
        sx={{ flex: 1, minWidth: 0, outline: 'none' }}
      >
        <Box sx={{ height: HEADER_HEIGHT }} />
        <Box
          sx={{
            px: { xs: 2, md: 4 },
            py: { xs: 2.5, md: 3.5 },
            maxWidth: CONTENT_MAX_WIDTH,
            mx: 'auto',
          }}
        >
          {children}
        </Box>
      </Box>
    </Box>
  );
}
