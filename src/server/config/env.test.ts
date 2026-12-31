import { describe, expect, it } from 'vitest';
import { envSchema } from './env';

const base = {
  APP_URL: 'http://localhost:3000',
  DATABASE_URL: 'postgres://u:p@localhost:5433/db',
  JWT_PRIVATE_KEY: 'k'.repeat(120),
  JWT_PUBLIC_KEY: 'k'.repeat(120),
};
const s3 = {
  S3_REGION: 'ap-south-1',
  S3_BUCKET: 'nextcon-files',
  S3_ACCESS_KEY_ID: 'AKIDEXAMPLE',
  S3_SECRET_ACCESS_KEY: 'secret',
};

describe('storage settings', () => {
  it('uses local disk unless told otherwise, and needs no S3 values for it', () => {
    const out = envSchema.parse(base);
    expect(out.STORAGE_DRIVER).toBe('local');
    expect(out.STORAGE_DIR).toBe('./storage');
  });

  it('needs every S3 value when the driver is s3, and names the missing ones', () => {
    const res = envSchema.safeParse({ ...base, STORAGE_DRIVER: 's3', S3_BUCKET: 'nextcon-files' });
    expect(res.success).toBe(false);
    expect(res.error?.issues.map((i) => i.path.join('.')).sort()).toEqual([
      'S3_ACCESS_KEY_ID',
      'S3_REGION',
      'S3_SECRET_ACCESS_KEY',
    ]);
    expect(envSchema.parse({ ...base, STORAGE_DRIVER: 's3', ...s3 }).STORAGE_DRIVER).toBe('s3');
  });

  it('refuses the old r2 driver, a bad bucket name and a region that is not an AWS region', () => {
    expect(envSchema.safeParse({ ...base, STORAGE_DRIVER: 'r2' }).success).toBe(false);
    const issues = (extra: Record<string, string>) =>
      envSchema
        .safeParse({ ...base, STORAGE_DRIVER: 's3', ...s3, ...extra })
        .error?.issues.map((i) => i.path.join('.'));
    expect(issues({ S3_BUCKET: 'Bad_Name' })).toEqual(['S3_BUCKET']);
    // Dots break the bucket's HTTPS certificate in the <bucket>.s3.<region> address.
    expect(issues({ S3_BUCKET: 'nextcon.files' })).toEqual(['S3_BUCKET']);
    expect(issues({ S3_REGION: 'evil.example.com/x' })).toEqual(['S3_REGION']);
    expect(issues({ S3_REGION: 'ap-south-1.evil.example/x' })).toEqual(['S3_REGION']);
    expect(issues({ S3_REGION: 'us-east-1' })).toBeUndefined();
  });
});

describe('Cloudinary storage settings', () => {
  const cld = {
    CLOUDINARY_CLOUD_NAME: 'demo-cloud',
    CLOUDINARY_API_KEY: '1234',
    CLOUDINARY_API_SECRET: 'secret',
  };

  it('needs every Cloudinary value when chosen, and names the missing ones', () => {
    const res = envSchema.safeParse({ ...base, STORAGE_DRIVER: 'cloudinary' });
    expect(res.error?.issues.map((i) => i.path.join('.')).sort()).toEqual([
      'CLOUDINARY_API_KEY',
      'CLOUDINARY_API_SECRET',
      'CLOUDINARY_CLOUD_NAME',
    ]);
    expect(envSchema.parse({ ...base, STORAGE_DRIVER: 'cloudinary', ...cld }).STORAGE_DRIVER).toBe(
      'cloudinary',
    );
  });

  it('refuses a cloud name that could change the request address', () => {
    const res = envSchema.safeParse({
      ...base,
      STORAGE_DRIVER: 'cloudinary',
      ...cld,
      CLOUDINARY_CLOUD_NAME: 'evil/x?y',
    });
    expect(res.error?.issues.map((i) => i.path.join('.'))).toEqual(['CLOUDINARY_CLOUD_NAME']);
  });
});
