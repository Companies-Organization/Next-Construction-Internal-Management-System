/** Writes the macOS schedule that runs `npm run backup` every day at 13:00. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const agents = path.join(homedir(), 'Library', 'LaunchAgents');
const file = path.join(agents, 'lk.nextconstruction.backup.plist');
const log = path.join(homedir(), 'Library', 'Logs', 'nextcon-backup.log');
const args = [
  process.execPath,
  path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs'),
  '--conditions=react-server',
  path.join(root, 'scripts', 'backup.ts'),
];

mkdirSync(agents, { recursive: true });
writeFileSync(
  file,
  `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>lk.nextconstruction.backup</string>
  <key>ProgramArguments</key>
  <array>${args.map((a) => `<string>${xml(a)}</string>`).join('')}</array>
  <key>WorkingDirectory</key><string>${xml(root)}</string>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string></dict>
  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>13</integer><key>Minute</key><integer>0</integer></dict>
  <key>StandardOutPath</key><string>${xml(log)}</string>
  <key>StandardErrorPath</key><string>${xml(log)}</string>
</dict></plist>
`,
);
console.log(`Written: ${file}\nTurn it on with:\n  launchctl load -w "${file}"\nLog: ${log}`);
