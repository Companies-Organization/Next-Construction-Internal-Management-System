import { renderToBuffer } from '@react-pdf/renderer';
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { auditFileName } from '@/lib/site-audit';
import { colomboToday } from '@/lib/site-plan';
import { auditPeriodSchema } from '@/lib/validation/site-audit';
import { requireRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { api, json, preflight } from '@/server/http/api';
import { SiteAuditPdf } from '@/server/pdf/SiteAuditPdf';
import { letterheadForPdf } from '@/server/services/company-profile.service';
import { siteAudit } from '@/server/services/site-audit.service';

export const dynamic = 'force-dynamic';

/**
 * The site audit as a PDF download: every payment and cash movement of one site, for the whole
 * project or for `?from=YYYY-MM-DD&to=YYYY-MM-DD`. Admin only.
 */
export const GET = api(
  async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const user = await requireRole(['ADMIN']);
    const { id } = await params;
    const notFound = () => json({ error: 'Not found' }, { status: 404 });
    if (!z.uuid().safeParse(id).success) return notFound();

    const q = req.nextUrl.searchParams;
    const period = auditPeriodSchema.safeParse({ from: q.get('from'), to: q.get('to') });
    if (!period.success) {
      const issue = period.error.issues[0];
      return json(
        {
          error: issue?.message ?? 'Check the dates.',
          fieldErrors: { [String(issue?.path[0] ?? 'from')]: [issue?.message] },
        },
        { status: 400 },
      );
    }

    const ds = await getDataSource();
    const [site] = (await ds.query(
      `SELECT "siteNo" FROM sites WHERE id = $1 AND "deletedAt" IS NULL`,
      [id],
    )) as { siteNo: string }[];
    if (!site) return notFound();

    const audit = await siteAudit(ds, id, period.data, user.fullName);
    const { letterhead, logo } = await letterheadForPdf(ds);
    const pdf = await renderToBuffer(SiteAuditPdf({ audit, letterhead, logo }));
    const name = auditFileName(site.siteNo, period.data, colomboToday());
    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Length': String(pdf.length),
        'Content-Disposition': `attachment; filename="${name}"`,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  },
);

export const OPTIONS = preflight;
