import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import { createServer } from 'node:net';

const envFile = new URL('../.env', import.meta.url);
const exampleFile = new URL('../.env.example', import.meta.url);
const secretPlaceholder = value => !value || value === 'GENERATE_WITH_SETUP';

export async function initializeConfig() {
  let text;
  try {
    text = await readFile(envFile, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await copyFile(exampleFile, envFile);
    text = await readFile(envFile, 'utf8');
    console.log('Created private .env from the template. Edit database and SMTP settings before starting.');
  }
  loadEnvFile(envFile);
  if (secretPlaceholder(process.env.SESSION_SECRET)) {
    const secret = randomBytes(32).toString('hex');
    const line = `SESSION_SECRET=${secret}`;
    text = /^\s*SESSION_SECRET=.*$/m.test(text)
      ? text.replace(/^\s*SESSION_SECRET=.*$/m, line)
      : text.trimEnd() + '\n' + line + '\n';
    await writeFile(envFile, text, { mode: 0o600 });
    process.env.SESSION_SECRET = secret;
    console.log('Generated and saved SESSION_SECRET privately. Existing configured secrets are preserved.');
  }
}

const placeholder = value => !value || /YOUR_|GENERATE_WITH_SETUP/.test(value);

export function checkConfiguration(api = true) {
  const apiPort = Number(process.env.API_PORT || 8080);
  const expoPort = Number(process.env.EXPO_PORT || 8081);
  for (const [name, port] of [['API_PORT', apiPort], ['EXPO_PORT', expoPort]]) {
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`${name} must be a valid port number.`);
  }
  if (apiPort === expoPort) throw new Error('API_PORT and EXPO_PORT must be different.');
  const origin = new URL(process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8080');
  if (!['http:', 'https:'].includes(origin.protocol)) throw new Error('EXPO_PUBLIC_API_URL must use http or https.');
  if (['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)
      && Number(origin.port || (origin.protocol === 'https:' ? 443 : 80)) !== apiPort) {
    throw new Error('EXPO_PUBLIC_API_URL does not match API_PORT. Update both in .env and restart API and Expo.');
  }
  if (!api) return;
  for (const key of ['DATABASE_URL', 'SESSION_SECRET', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD']) {
    if (placeholder(process.env[key])) throw new Error(`Set ${key} in the main .env file. Run pnpm setup first.`);
  }
  if (process.env.SESSION_SECRET.length < 32) throw new Error('SESSION_SECRET must contain at least 32 characters.');
}

export async function checkPort(port, label) {
  await new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', error => reject(new Error(
      error.code === 'EADDRINUSE'
        ? `${label} port ${port} is already in use. Stop the previous JobConnect server or the other program (for example Apache/httpd). No existing process was stopped.`
        : `${label} port ${port} is unavailable (${error.code}).`
    )));
    server.listen(port, '0.0.0.0', () => server.close(resolve));
  });
}
