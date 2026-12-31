import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CloudinaryStorage, LocalStorage, MissingFileError, S3Storage } from './storage';
import { createHash } from 'node:crypto';

const S3 = {
  region: 'ap-south-1',
  bucket: 'nextcon-files',
  accessKeyId: 'AKIDTEST',
  secretAccessKey: 'SECRET-DO-NOT-LEAK',
};
const KEY = '2026/11/0b6f8c1e-4a3c-4f0e-9a51-1d2e3f4a5b6c.png';

/** Fakes the network: records each signed request and answers with `reply`. */
function fakeFetch(reply: () => Response) {
  const seen: Request[] = [];
  const inits: (RequestInit | undefined)[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      seen.push(input instanceof Request ? input : new Request(input, init));
      inits.push(init);
      return reply();
    }),
  );
  return Object.assign(seen, { inits });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('S3Storage (AWS S3)', () => {
  it('PUTs the bytes to <bucket>.s3.<region>.amazonaws.com/<key>, signed for S3 in that region', async () => {
    const seen = fakeFetch(() => new Response(null, { status: 200 }));
    await new S3Storage(S3).put(KEY, Buffer.from('hello'));
    expect(seen).toHaveLength(1);
    const req = seen[0]!;
    expect(req.method).toBe('PUT');
    expect(req.url).toBe(`https://nextcon-files.s3.ap-south-1.amazonaws.com/${KEY}`);
    const auth = req.headers.get('authorization') ?? '';
    expect(auth).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKIDTEST\/\d{8}\/ap-south-1\/s3\/aws4_request/,
    );
    expect(auth).not.toContain(S3.secretAccessKey);
    expect(Buffer.from(await req.arrayBuffer()).toString()).toBe('hello');
  });

  it('sends the upload as plain bytes, so Node sets Content-Length (S3 answers chunked uploads with 501)', async () => {
    const seen = fakeFetch(() => new Response(null, { status: 200 }));
    await new S3Storage(S3).put(KEY, Buffer.from('hello'));
    const body = seen.inits[0]?.body;
    expect(body).toBeInstanceOf(Uint8Array);
    expect(Buffer.from(body as Uint8Array).toString()).toBe('hello');
  });

  it('tries again after a 503, but never after a final answer like 403', async () => {
    const answers = [503, 200];
    const seen = fakeFetch(() => new Response('x', { status: answers.shift() ?? 200 }));
    await new S3Storage(S3).get(KEY);
    expect(seen).toHaveLength(2);
    const once = fakeFetch(() => new Response('denied', { status: 403 }));
    await expect(new S3Storage(S3).get(KEY)).rejects.toThrow('403');
    expect(once).toHaveLength(1);
  });

  it('GETs the bytes back as a Buffer', async () => {
    const seen = fakeFetch(() => new Response('pdf-bytes', { status: 200 }));
    const data = await new S3Storage(S3).get(KEY);
    expect(seen[0]!.method).toBe('GET');
    expect(data.toString()).toBe('pdf-bytes');
  });

  it('reads a 404 as a missing file', async () => {
    fakeFetch(() => new Response('NoSuchKey', { status: 404 }));
    await expect(new S3Storage(S3).get(KEY)).rejects.toBeInstanceOf(MissingFileError);
  });

  it('fails other errors without the secret, the key id or the bucket in the message', async () => {
    fakeFetch(() => new Response('denied', { status: 403 }));
    const err = (await new S3Storage(S3).get(KEY).then(
      () => null,
      (e: unknown) => e,
    )) as Error;
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(MissingFileError);
    expect(err.message).toContain('403');
    expect(err.message).not.toContain(S3.secretAccessKey);
    expect(err.message).not.toContain(S3.accessKeyId);
    expect(err.message).not.toContain(S3.bucket);
    await expect(new S3Storage(S3).put(KEY, Buffer.from('x'))).rejects.toThrow('403');
  });

  it('DELETEs, and a missing object is already gone', async () => {
    const seen = fakeFetch(() => new Response(null, { status: 404 }));
    await new S3Storage(S3).remove(KEY);
    expect(seen[0]!.method).toBe('DELETE');
  });

  it('refuses a bad key before any request', async () => {
    const seen = fakeFetch(() => new Response(null, { status: 200 }));
    const s = new S3Storage(S3);
    for (const bad of [
      '',
      '../x.png',
      '2026/../../x.png',
      '/abs.png',
      'a//b.png',
      'a b.png',
      'a\\b.png',
    ]) {
      await expect(s.get(bad), bad).rejects.toThrow('Invalid storage key');
    }
    expect(seen).toHaveLength(0);
  });
});

const CLD = { cloudName: 'demo-cloud', apiKey: '1234', apiSecret: 'SECRET-DO-NOT-LEAK' };

/** Cloudinary's rule: sorted `name=value` pairs joined by `&`, then the secret, hashed with SHA-1. */
const sign = (params: Record<string, string>) =>
  createHash('sha1')
    .update(
      Object.keys(params)
        .sort()
        .map((k) => `${k}=${params[k]}`)
        .join('&') + CLD.apiSecret,
    )
    .digest('hex');

describe('CloudinaryStorage', () => {
  it('uploads a signed, private (authenticated) raw file under the storage key', async () => {
    const seen = fakeFetch(() => new Response('{}', { status: 200 }));
    await new CloudinaryStorage(CLD).put(KEY, Buffer.from('hello'));
    const req = seen[0]!;
    expect(req.method).toBe('POST');
    expect(req.url).toBe('https://api.cloudinary.com/v1_1/demo-cloud/raw/upload');
    const form = await req.formData();
    const signed = {
      overwrite: 'false',
      public_id: KEY,
      timestamp: String(form.get('timestamp')),
      type: 'authenticated',
    };
    expect(form.get('public_id')).toBe(KEY);
    expect(form.get('type')).toBe('authenticated');
    expect(form.get('api_key')).toBe('1234');
    expect(form.get('signature')).toBe(sign(signed));
    expect(await (form.get('file') as Blob).text()).toBe('hello');
    expect([...form.values()].map(String).join()).not.toContain(CLD.apiSecret);
  });

  it('downloads through the signed API link', async () => {
    const seen = fakeFetch(() => new Response('pdf-bytes', { status: 200 }));
    expect((await new CloudinaryStorage(CLD).get(KEY)).toString()).toBe('pdf-bytes');
    const url = new URL(seen[0]!.url);
    expect(url.origin + url.pathname).toBe(
      'https://api.cloudinary.com/v1_1/demo-cloud/raw/download',
    );
    const q = Object.fromEntries(url.searchParams);
    expect(q.signature).toBe(
      sign({ public_id: KEY, timestamp: q.timestamp!, type: 'authenticated' }),
    );
    expect(q.api_key).toBe('1234');
    expect(url.href).not.toContain(CLD.apiSecret);
  });

  it('reads a 404 as a missing file', async () => {
    fakeFetch(() => new Response('no', { status: 404 }));
    await expect(new CloudinaryStorage(CLD).get(KEY)).rejects.toBeInstanceOf(MissingFileError);
  });

  it('deletes with a signed destroy, and a missing file is already gone', async () => {
    const seen = fakeFetch(() => new Response('{"result":"not found"}', { status: 200 }));
    await new CloudinaryStorage(CLD).remove(KEY);
    expect(seen[0]!.url).toBe('https://api.cloudinary.com/v1_1/demo-cloud/raw/destroy');
    const form = await seen[0]!.formData();
    expect(form.get('signature')).toBe(
      sign({
        invalidate: 'true',
        public_id: KEY,
        timestamp: String(form.get('timestamp')),
        type: 'authenticated',
      }),
    );
  });

  it('fails a delete that Cloudinary did not carry out', async () => {
    fakeFetch(() => new Response('{"result":"error"}', { status: 200 }));
    await expect(new CloudinaryStorage(CLD).remove(KEY)).rejects.toThrow('delete failed');
  });

  it('tries again after a 503, and fails a 401 without naming the account or secret', async () => {
    const answers = [503, 200];
    const seen = fakeFetch(() => new Response('x', { status: answers.shift() ?? 200 }));
    await new CloudinaryStorage(CLD).put(KEY, Buffer.from('x'));
    expect(seen).toHaveLength(2);
    fakeFetch(() => new Response('denied', { status: 401 }));
    const err = (await new CloudinaryStorage(CLD).get(KEY).catch((e: unknown) => e)) as Error;
    expect(err.message).toContain('401');
    for (const secret of [CLD.apiSecret, CLD.apiKey, CLD.cloudName])
      expect(err.message).not.toContain(secret);
  });

  it('refuses a bad key before any request', async () => {
    const seen = fakeFetch(() => new Response('{}', { status: 200 }));
    const s = new CloudinaryStorage(CLD);
    for (const bad of ['', '../x.png', 'a//b.png', 'a&type=upload.png']) {
      await expect(s.get(bad), bad).rejects.toThrow('Invalid storage key');
      await expect(s.put(bad, Buffer.from('x')), bad).rejects.toThrow('Invalid storage key');
      await expect(s.remove(bad), bad).rejects.toThrow('Invalid storage key');
    }
    expect(seen).toHaveLength(0);
  });
});

describe('LocalStorage', () => {
  it('refuses keys that would leave the storage folder, for every operation', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'nextcon-storage-'));
    try {
      const s = new LocalStorage(dir);
      for (const bad of ['../x.png', '2026/../../x.png', '/etc/x.png', 'a//b.png', '..', '']) {
        await expect(s.get(bad), bad).rejects.toThrow('Invalid storage key');
        await expect(s.put(bad, Buffer.from('x')), bad).rejects.toThrow('Invalid storage key');
        await expect(s.remove(bad), bad).rejects.toThrow('Invalid storage key');
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('reads a file that is not there as a missing file', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'nextcon-storage-'));
    try {
      const s = new LocalStorage(dir);
      await expect(s.get(KEY)).rejects.toBeInstanceOf(MissingFileError);
      await s.put(KEY, Buffer.from('ok'));
      expect((await s.get(KEY)).toString()).toBe('ok');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
