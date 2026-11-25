import { NextResponse } from 'next/server';
import { getDataSource } from '@/server/db/data-source';

export const dynamic = 'force-dynamic';

/** Liveness + DB check for Docker/uptime monitoring. Reveals nothing else. */
export async function GET() {
  try {
    const ds = await getDataSource();
    await ds.query('SELECT 1');
    return NextResponse.json({ status: 'ok' });
  } catch {
    return NextResponse.json({ status: 'error' }, { status: 503 });
  }
}
