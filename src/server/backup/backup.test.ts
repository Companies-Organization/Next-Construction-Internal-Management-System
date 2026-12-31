import { afterEach, describe, expect, it, vi } from 'vitest';
import { decrypt, encrypt } from './crypto';
import { listCloudinaryKeys } from './cloudinary-list';

const PASSWORD = 'correct horse battery';

describe('backup encryption', () => {
  it('gives back the same bytes with the same password, and hides them until then', () => {
    const plain = Buffer.from('NIC 199012345678 account 0012');
    const sealed = encrypt(plain, PASSWORD);
    expect(sealed.includes(Buffer.from('199012345678'))).toBe(false);
    expect(decrypt(sealed, PASSWORD).equals(plain)).toBe(true);
  });

  it('never makes the same output twice', () => {
    const plain = Buffer.from('same');
    expect(encrypt(plain, PASSWORD).equals(encrypt(plain, PASSWORD))).toBe(false);
  });

  it('refuses a wrong password, a changed file and a file that is not a backup', () => {
    const sealed = encrypt(Buffer.from('data'), PASSWORD);
    expect(() => decrypt(sealed, 'wrong password here')).toThrow('Wrong password');
    const changed = Buffer.from(sealed);
    changed[changed.length - 1]! ^= 1;
    expect(() => decrypt(changed, PASSWORD)).toThrow('Wrong password');
    expect(() => decrypt(Buffer.from('hello'), PASSWORD)).toThrow('Not a backup file');
  });

  it('refuses a short password', () => {
    expect(() => encrypt(Buffer.from('x'), 'short')).toThrow('at least 12');
  });
});

describe('listCloudinaryKeys', () => {
  afterEach(() => vi.unstubAllGlobals());
  const cfg = { cloudName: 'demo', apiKey: '1', apiSecret: 'SECRET' };

  it('reads every page of private raw files', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      urls.push(url);
      return Response.json(
        urls.length === 1
          ? { resources: [{ public_id: '2026/12/a.png' }], next_cursor: 'n2' }
          : { resources: [{ public_id: '2026/12/b.pdf' }] },
      );
    });
    expect(await listCloudinaryKeys(cfg)).toEqual(['2026/12/a.png', '2026/12/b.pdf']);
    expect(urls[0]).toContain('/v1_1/demo/resources/raw/authenticated');
    expect(urls[1]).toContain('next_cursor=n2');
  });

  it('fails without the secret in the message', async () => {
    vi.stubGlobal('fetch', async () => new Response('no', { status: 401 }));
    await expect(listCloudinaryKeys(cfg)).rejects.toThrow('HTTP 401');
    await expect(listCloudinaryKeys(cfg)).rejects.not.toThrow('SECRET');
  });
});
