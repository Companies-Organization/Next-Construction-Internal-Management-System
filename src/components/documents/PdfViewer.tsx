'use client';
import CloseIcon from '@mui/icons-material/Close';
import DownloadOutlined from '@mui/icons-material/DownloadOutlined';
import OpenInNewOutlined from '@mui/icons-material/OpenInNewOutlined';
import PictureAsPdfOutlined from '@mui/icons-material/PictureAsPdfOutlined';
import PrintOutlined from '@mui/icons-material/PrintOutlined';
import ZoomInOutlined from '@mui/icons-material/ZoomInOutlined';
import ZoomOutOutlined from '@mui/icons-material/ZoomOutOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import { useTheme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { apiFetch } from '@/lib/http/api-fetch';
import { t } from '@/lib/strings/en';

const S = t.documents;

const nameFrom = (header: string | null): string =>
  /filename="([^"]+)"/.exec(header ?? '')?.[1] ?? 'document.pdf';

/** A refusal the server explained; its text is shown to the person. */
class ServerMessage extends Error {
  constructor(message: string | null) {
    super(message ?? '');
  }
}

type Pdf = { blob: Blob; fileName: string };
type State =
  { status: 'loading' } | { status: 'error'; message: string | null } | ({ status: 'ready' } & Pdf);

/**
 * Fetches the PDF with `apiFetch` (it renews an expired sign-in and retries) and keeps the file
 * in memory for the frame and the download. The result is kept with the id it belongs to, so
 * another id reads as loading.
 */
function usePdf(id: string | null, src?: string): State {
  const [result, setResult] = useState<{ id: string; state: State } | null>(null);
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void (async () => {
      let state: State;
      try {
        const res = await apiFetch(src ?? `/api/documents/${id}/pdf`);
        if (!res.ok) {
          // The server's own words (for example "the audit figures do not match") are shown as they are.
          const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
          throw new ServerMessage(typeof body?.error === 'string' ? body.error : null);
        }
        const blob = new Blob([await res.blob()], { type: 'application/pdf' });
        state = {
          status: 'ready',
          blob,
          fileName: nameFrom(res.headers.get('content-disposition')),
        };
      } catch (err) {
        state = { status: 'error', message: err instanceof ServerMessage ? err.message : null };
      }
      if (!cancelled) setResult({ id, state });
    })();
    return () => {
      cancelled = true;
      setResult(null);
    };
  }, [id, src]);
  return result && result.id === id ? result.state : { status: 'loading' };
}

/** Zoom steps in percent; "fit" shows the whole page in the dialog. */
const ZOOMS = [50, 75, 100, 125, 150, 200, 300] as const;
type Zoom = 'fit' | (typeof ZOOMS)[number];

/** From "fit" the next step in is 100 % and out is 50 %. */
function nextZoom(z: Zoom, dir: 1 | -1): Zoom {
  if (z === 'fit') return dir === 1 ? 100 : 50;
  const i = ZOOMS.indexOf(z) + dir;
  return ZOOMS[Math.min(Math.max(i, 0), ZOOMS.length - 1)]!;
}

/**
 * Asks the browser's PDF viewer to hide its own toolbar and side panel, and to fit the whole
 * page or use a zoom (Chrome and Edge follow these; other browsers ignore them). Print, Download
 * and zoom live in the dialog header.
 */
const viewerParams = (z: Zoom) => `#toolbar=0&navpanes=0&${z === 'fit' ? 'view=Fit' : `zoom=${z}`}`;

function save({ blob, fileName }: Pdf) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * The browser's PDF viewer draws a blob: URL only the first time it is loaded, so every zoom
 * gets a new URL for the same file. All of them are released when the dialog closes.
 */
function useFrameUrls(pdf: State, zoom: Zoom) {
  // One set for the life of the dialog; it only tracks URLs to release, nothing renders from it.
  const [made] = useState(() => new Set<string>());
  const blob = pdf.status === 'ready' ? pdf.blob : null;
  const url = useMemo(() => {
    if (!blob) return null;
    const u = URL.createObjectURL(blob);
    made.add(u);
    return u;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new zoom needs a new URL
  }, [blob, zoom, made]);
  const release = () => {
    made.forEach((u) => URL.revokeObjectURL(u));
    made.clear();
  };
  useEffect(() => () => made.forEach((u) => URL.revokeObjectURL(u)), [made]);
  return { url, release };
}

/** The document's PDF in a large dialog, with Download, an optional Open document, and Close. */
export function PdfViewerDialog({
  id,
  title,
  onClose,
  showOpen = false,
  src,
}: {
  /** The document to show; null keeps the dialog closed. */
  id: string | null;
  title: string;
  onClose: () => void;
  showOpen?: boolean;
  /** Another PDF address (for example a site audit); without it the document's own PDF is shown. */
  src?: string;
}) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const router = useRouter();
  const titleId = useId();
  const pdf = usePdf(id, src);
  const frame = useRef<HTMLIFrameElement>(null);
  const [zoom, setZoom] = useState<Zoom>('fit');
  const frameUrl = useFrameUrls(pdf, zoom);
  const close = () => {
    setZoom('fit');
    frameUrl.release();
    onClose();
  };
  const ready = pdf.status === 'ready';

  return (
    <Dialog
      open={!!id}
      onClose={close}
      fullScreen={fullScreen}
      fullWidth
      maxWidth="lg"
      aria-labelledby={titleId}
      slotProps={{ paper: { sx: { height: fullScreen ? '100%' : '92vh' } } }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          flexWrap: 'wrap',
          px: 2.5,
          py: 1.5,
          borderBottom: 1,
          borderColor: 'divider',
        }}
      >
        <Typography id={titleId} variant="h5" component="h2" noWrap sx={{ flex: 1, minWidth: 0 }}>
          {title}
        </Typography>
        {showOpen && id ? (
          <Button
            variant="outlined"
            startIcon={<OpenInNewOutlined />}
            onClick={() => router.push(`/documents/${id}`)}
          >
            {S.openDocument}
          </Button>
        ) : null}
        <Box
          role="group"
          aria-label={S.zoom}
          sx={{
            display: 'flex',
            alignItems: 'center',
            border: 1,
            borderColor: 'divider',
            borderRadius: 2,
          }}
        >
          <Tooltip title={S.zoomOut}>
            <span>
              <IconButton
                aria-label={S.zoomOut}
                disabled={!ready || zoom === ZOOMS[0]}
                onClick={() => setZoom((z) => nextZoom(z, -1))}
              >
                <ZoomOutOutlined />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title={S.zoomFit}>
            <span>
              <Button
                size="small"
                aria-label={S.zoomFit}
                disabled={!ready || zoom === 'fit'}
                onClick={() => setZoom('fit')}
                sx={{ minWidth: 64, color: 'text.primary' }}
              >
                {zoom === 'fit' ? S.zoomFitShort : `${zoom}%`}
              </Button>
            </span>
          </Tooltip>
          <Tooltip title={S.zoomIn}>
            <span>
              <IconButton
                aria-label={S.zoomIn}
                disabled={!ready || zoom === ZOOMS[ZOOMS.length - 1]}
                onClick={() => setZoom((z) => nextZoom(z, 1))}
              >
                <ZoomInOutlined />
              </IconButton>
            </span>
          </Tooltip>
        </Box>
        <Button
          variant="outlined"
          startIcon={<PrintOutlined />}
          disabled={pdf.status !== 'ready'}
          onClick={() => frame.current?.contentWindow?.print()}
        >
          {S.printPdf}
        </Button>
        <Button
          variant="contained"
          startIcon={<DownloadOutlined />}
          disabled={pdf.status !== 'ready'}
          onClick={() => pdf.status === 'ready' && save(pdf)}
        >
          {S.downloadPdf}
        </Button>
        <IconButton
          onClick={close}
          aria-label={t.common.close}
          sx={{ border: 1, borderColor: 'divider', width: 34, height: 34 }}
        >
          <CloseIcon sx={{ fontSize: 18 }} />
        </IconButton>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, bgcolor: 'action.hover', display: 'flex' }}>
        {pdf.status === 'ready' && frameUrl.url ? (
          <Box
            component="iframe"
            key={frameUrl.url}
            ref={frame}
            src={`${frameUrl.url}${viewerParams(zoom)}`}
            title={S.pdfFrameTitle(title)}
            sx={{ flex: 1, border: 0, width: '100%', height: '100%' }}
          />
        ) : pdf.status === 'error' ? (
          <Alert severity="error" sx={{ m: 2.5, alignSelf: 'flex-start', flex: 1 }}>
            {pdf.message || S.downloadFailed}
          </Alert>
        ) : (
          <Box sx={{ m: 'auto', textAlign: 'center' }}>
            <CircularProgress aria-label={S.loadingPdf} />
          </Box>
        )}
      </Box>
    </Dialog>
  );
}

/** "View PDF" button that opens the viewer dialog. */
export function ViewPdfButton({ id, title }: { id: string; title: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outlined" startIcon={<PictureAsPdfOutlined />} onClick={() => setOpen(true)}>
        {S.viewPdf}
      </Button>
      <PdfViewerDialog id={open ? id : null} title={title} onClose={() => setOpen(false)} />
    </>
  );
}
