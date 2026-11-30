import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalStorage, MissingFileError, S3Storage } from './storage';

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
