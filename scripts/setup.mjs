import { initializeConfig } from './local-config.mjs';

try {
  await initializeConfig();
  console.log('Setup complete. Keep .env private. Configure DATABASE_URL, SMTP and admin credentials locally.');
  console.log('Existing database? Do NOT restore it again. Run pnpm doctor, then pnpm dev.');
} catch (error) {
  console.error('Setup failed:', error.code || 'Unable to read/write the private .env file.');
  process.exitCode = 1;
}
