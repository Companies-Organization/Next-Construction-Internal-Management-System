/**
 * Creates the RSA key pair that signs access tokens and writes it to .env
 * (JWT_PRIVATE_KEY / JWT_PUBLIC_KEY as one-line base64 PEM, plus JWT_KEY_ID).
 *
 *   npm run keys:generate            only if the keys are missing
 *   npm run keys:generate -- --force replace existing keys (signs everyone out)
 *   npm run keys:generate -- --print print the lines instead of writing .env (for servers)
 */
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const force = process.argv.includes('--force');
const print = process.argv.includes('--print');

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 3072,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
const values: Record<string, string> = {
  JWT_PRIVATE_KEY: Buffer.from(privateKey).toString('base64'),
  JWT_PUBLIC_KEY: Buffer.from(publicKey).toString('base64'),
  JWT_KEY_ID: `k-${new Date().toISOString().slice(0, 10)}-${randomBytes(3).toString('hex')}`,
};

if (print) {
  for (const [k, v] of Object.entries(values)) console.log(`${k}=${v}`);
  process.exit(0);
}

const file = '.env';
let text = existsSync(file) ? readFileSync(file, 'utf8') : '';
const has = (k: string) => new RegExp(`^${k}=.+`, 'm').test(text);
if (has('JWT_PRIVATE_KEY') && !force) {
  console.log('Keys already in .env. Use "-- --force" to replace them (everyone is signed out).');
  process.exit(0);
}
for (const [k, v] of Object.entries(values)) {
  const line = `${k}=${v}`;
  text = has(k) ? text.replace(new RegExp(`^${k}=.*$`, 'm'), line) : `${text.trimEnd()}\n${line}\n`;
}
writeFileSync(file, text, { mode: 0o600 });
console.log(`Wrote new RSA keys to .env (key id ${values.JWT_KEY_ID}).`);
