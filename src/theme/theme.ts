'use client';
import { alpha, createTheme } from '@mui/material/styles';
import type {} from '@mui/x-date-pickers/themeAugmentation';
import { brand } from './brand';

declare module '@mui/material/styles' {
  interface PaletteColor {
    lighter?: string;
  }
  interface SimplePaletteColorOptions {
    lighter?: string;
  }
  interface Palette {
    grey50: string;
  }
  interface PaletteOptions {
    grey50?: string;
  }
}

export const SIDEBAR_WIDTH = 260;
export const SIDEBAR_COLLAPSED_WIDTH = 76;
export const HEADER_HEIGHT = 64;
/** Page content is centred and capped at this width, like the reference layout. */
export const CONTENT_MAX_WIDTH = 1240;

const border = '#E6E9ED';
const textPrimary = '#1A1D21';
const textSecondary = '#5F6670';

export const theme = createTheme({
  cssVariables: true,
  palette: {
    mode: 'light',
    primary: {
      main: brand.blue,
      dark: '#356582',
      light: '#7AA3BC',
      lighter: '#E8F0F5',
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: brand.orange,
      dark: brand.orangeDark,
      lighter: '#FCEFE4',
      contrastText: '#FFFFFF',
    },
    info: { main: brand.teal, lighter: '#E5EFF0' },
    success: { main: '#2E8B57', dark: '#1F6B41', lighter: '#E3F5EA' },
    warning: { main: '#D9822B', dark: '#A4560E', lighter: '#FFF1E0' },
    error: { main: '#D93636', dark: '#B42323', lighter: '#FDECEC' },
    text: { primary: textPrimary, secondary: textSecondary, disabled: '#9AA1A9' },
    background: { default: '#FFFFFF', paper: '#FFFFFF' },
    divider: border,
    grey50: '#F6F8FA',
  },
  shape: { borderRadius: 8 },
  typography: {
    fontFamily: 'var(--font-sans), system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    fontSize: 14,
    h1: { fontSize: '2.25rem', fontWeight: 500, lineHeight: 1.25 },
    h2: { fontSize: '1.75rem', fontWeight: 500, lineHeight: 1.3 },
    h3: { fontSize: '1.5rem', fontWeight: 500, lineHeight: 1.3 },
    h4: { fontSize: '1.25rem', fontWeight: 500, lineHeight: 1.4 },
    h5: { fontSize: '1.125rem', fontWeight: 500, lineHeight: 1.4 },
    h6: { fontSize: '1rem', fontWeight: 500, lineHeight: 1.5 },
    subtitle1: { fontSize: '0.9375rem', fontWeight: 500 },
    subtitle2: { fontSize: '0.875rem', fontWeight: 500 },
    body1: { fontSize: '0.875rem', lineHeight: 1.5 },
    body2: { fontSize: '0.8125rem', lineHeight: 1.5 },
    caption: { fontSize: '0.75rem', lineHeight: 1.4 },
    button: { textTransform: 'none', fontWeight: 500, fontSize: '0.875rem' },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: { body: { WebkitFontSmoothing: 'antialiased' } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 8, padding: '7px 16px', minHeight: 38 },
        sizeSmall: { padding: '4px 12px', minHeight: 32, fontSize: '0.8125rem' },
        sizeLarge: { padding: '10px 22px', minHeight: 44, fontSize: '0.9375rem' },
        outlined: ({ theme: t }) => ({
          borderColor: t.palette.divider,
          color: t.palette.text.primary,
          '&:hover': { borderColor: t.palette.divider, backgroundColor: t.palette.grey50 },
        }),
        outlinedError: ({ theme: t }) => ({ color: t.palette.error.main }),
        startIcon: { marginRight: 6, '& > *:nth-of-type(1)': { fontSize: 18 } },
      },
    },
    MuiIconButton: {
      styleOverrides: { root: { borderRadius: 8 } },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { backgroundImage: 'none' } },
    },
    MuiCard: {
      styleOverrides: {
        root: ({ theme: t }) => ({ border: `1px solid ${t.palette.divider}`, borderRadius: 16 }),
      },
    },
    MuiCardContent: {
      styleOverrides: { root: { padding: 20, '&:last-child': { paddingBottom: 20 } } },
    },
    MuiAppBar: { defaultProps: { elevation: 0, color: 'inherit' } },
    MuiOutlinedInput: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          borderRadius: 8,
          backgroundColor: t.palette.background.paper,
          '& .MuiOutlinedInput-notchedOutline': { borderColor: t.palette.divider },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: '#C9CFD6' },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: t.palette.primary.main,
            borderWidth: 1,
          },
          '&.Mui-focused': { boxShadow: `0 0 0 3px ${alpha(t.palette.primary.main, 0.15)}` },
          '&.Mui-error.Mui-focused': {
            boxShadow: `0 0 0 3px ${alpha(t.palette.error.main, 0.15)}`,
          },
        }),
        input: { padding: '9.5px 12px', '&::placeholder': { color: '#9AA1A9', opacity: 1 } },
        inputSizeSmall: { padding: '7px 10px' },
        multiline: { padding: 0 },
      },
    },
    MuiTextField: { defaultProps: { fullWidth: true } },
    // Searchable lists: same height as plain inputs (MUI's default is taller).
    MuiAutocomplete: {
      styleOverrides: {
        root: {
          '& .MuiOutlinedInput-root': {
            paddingTop: 0,
            paddingBottom: 0,
            paddingLeft: 0,
            '& .MuiAutocomplete-input': { padding: '9.5px 4px 9.5px 12px' },
            '& .MuiAutocomplete-tag': { margin: '4px 0 4px 8px' },
          },
        },
        option: { fontSize: '0.875rem' },
      },
    },
    // Date pickers use their own input; match the height, radius and focus ring of other inputs.
    MuiPickersOutlinedInput: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          borderRadius: 8,
          '& .MuiPickersOutlinedInput-notchedOutline': { borderColor: t.palette.divider },
          '&:hover .MuiPickersOutlinedInput-notchedOutline': { borderColor: '#C9CFD6' },
          '&.Mui-focused .MuiPickersOutlinedInput-notchedOutline': {
            borderColor: t.palette.primary.main,
            borderWidth: 1,
          },
          '&.Mui-focused': { boxShadow: `0 0 0 3px ${alpha(t.palette.primary.main, 0.15)}` },
          // Same 38px height as other inputs (picker default is 53px).
          '& .MuiPickersInputBase-sectionsContainer': { padding: '9.5px 0', fontSize: '0.875rem' },
          '& .MuiIconButton-root': { padding: 6 },
          '& .MuiSvgIcon-root': { fontSize: 20 },
        }),
      },
    },
    MuiFormLabel: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          color: t.palette.text.primary,
          fontSize: '0.875rem',
          fontWeight: 400,
          '&.Mui-focused': { color: t.palette.text.primary },
          '&.Mui-error': { color: t.palette.text.primary },
        }),
        asterisk: ({ theme: t }) => ({ color: t.palette.error.main }),
      },
    },
    MuiFormHelperText: {
      styleOverrides: { root: { marginLeft: 0, marginTop: 4, fontSize: '0.75rem' } },
    },
    MuiDialog: {
      defaultProps: { fullWidth: true, maxWidth: 'sm' },
      styleOverrides: { paper: { borderRadius: 16 }, paperFullScreen: { borderRadius: 0 } },
    },
    MuiDialogTitle: {
      styleOverrides: { root: { padding: '18px 20px', fontSize: '1.125rem', fontWeight: 500 } },
    },
    MuiDialogContent: { styleOverrides: { root: { padding: 20 } } },
    MuiDialogActions: { styleOverrides: { root: { padding: '14px 20px' } } },
    MuiMenu: {
      styleOverrides: {
        paper: ({ theme: t }) => ({
          borderRadius: 10,
          border: `1px solid ${t.palette.divider}`,
          boxShadow: '0 8px 24px rgba(16, 24, 40, 0.08)',
          marginTop: 4,
        }),
        list: { padding: 6 },
      },
    },
    MuiPopover: {
      styleOverrides: {
        paper: ({ theme: t }) => ({
          borderRadius: 12,
          border: `1px solid ${t.palette.divider}`,
          boxShadow: '0 12px 32px rgba(16, 24, 40, 0.10)',
        }),
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: {
          borderRadius: 6,
          fontSize: '0.875rem',
          minHeight: 36,
          gap: 10,
          '& .MuiListItemIcon-root': { minWidth: 0 },
        },
      },
    },
    MuiListItemIcon: { styleOverrides: { root: { minWidth: 0 } } },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: 6, fontWeight: 500 },
        sizeSmall: { height: 22, fontSize: '0.75rem' },
        labelSmall: { paddingLeft: 8, paddingRight: 8 },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: { backgroundColor: textPrimary, fontSize: '0.75rem', borderRadius: 6 },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: { borderRadius: 8, fontSize: '0.875rem' },
        standardError: ({ theme: t }) => ({ backgroundColor: t.palette.error.lighter }),
        standardInfo: ({ theme: t }) => ({
          backgroundColor: t.palette.primary.lighter,
          color: t.palette.text.primary,
        }),
      },
    },
    MuiCheckbox: { defaultProps: { size: 'small' } },
    MuiBreadcrumbs: {
      styleOverrides: {
        root: { fontSize: '0.875rem' },
        separator: { marginLeft: 6, marginRight: 6 },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: { textTransform: 'none', fontSize: '0.9375rem', fontWeight: 500, minHeight: 44 },
      },
    },
    MuiPaginationItem: {
      styleOverrides: {
        root: { borderRadius: 8, fontSize: '0.875rem' },
      },
    },
  },
});
