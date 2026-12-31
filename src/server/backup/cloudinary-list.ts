/** The names of the app's private files in Cloudinary (Admin API, all pages). */
export async function listCloudinaryKeys(cfg: {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}): Promise<string[]> {
  const auth = `Basic ${Buffer.from(`${cfg.apiKey}:${cfg.apiSecret}`).toString('base64')}`;
  const base = `https://api.cloudinary.com/v1_1/${cfg.cloudName}/resources/raw/authenticated`;
  const keys: string[] = [];
  let cursor: string | undefined;
  do {
    const query = new URLSearchParams({ max_results: '500' });
    if (cursor) query.set('next_cursor', cursor);
    const res = await fetch(`${base}?${query}`, { headers: { Authorization: auth } });
    if (!res.ok) throw new Error(`Cloudinary list failed (HTTP ${res.status})`);
    const page = (await res.json()) as { resources: { public_id: string }[]; next_cursor?: string };
    keys.push(...page.resources.map((r) => r.public_id));
    cursor = page.next_cursor;
  } while (cursor);
  return keys;
}
