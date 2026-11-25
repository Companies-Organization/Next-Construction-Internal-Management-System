import { openDataSource } from './_db';

async function main(): Promise<void> {
  const cmd = process.argv[2] ?? 'run';
  const ds = await openDataSource();
  try {
    if (cmd === 'run') {
      const ran = await ds.runMigrations({ transaction: 'each' });
      console.log(
        ran.length ? `Applied: ${ran.map((m) => m.name).join(', ')}` : 'No pending migrations.',
      );
    } else if (cmd === 'revert') {
      await ds.undoLastMigration({ transaction: 'each' });
      console.log('Reverted last migration.');
    } else {
      throw new Error(`Unknown command: ${cmd}`);
    }
  } finally {
    await ds.destroy();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
