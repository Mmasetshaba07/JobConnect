import { spawn } from 'node:child_process';
import { initializeConfig, checkConfiguration, checkPort } from './local-config.mjs';
const cli = process.env.npm_execpath;
if (!cli) throw new Error('Run this command through pnpm.');
const isJavaScriptCli = /\.(?:cjs|mjs|js)$/i.test(cli);
const command = isJavaScriptCli ? process.execPath : cli;
const cliPrefix = isJavaScriptCli ? [cli] : [];
const mode = process.argv[2] ?? 'all';
const children = new Set();
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill('SIGTERM');
  process.exitCode = code;
}
function run(args, env = {}) {
  const child = spawn(command, [...cliPrefix, ...args], {
    stdio: 'inherit',
    env: { ...process.env, ...env },
    shell: process.platform === 'win32' && /\.(?:cmd|bat)$/i.test(command),
  });
  children.add(child);
  return new Promise((resolve, reject) => {
    child.on('error', error => { children.delete(child); reject(error); });
    child.on('exit', code => { children.delete(child); resolve(code ?? 0); });
  });
}
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
try {
  if (mode === 'build') {
    for (const name of ['api-server', 'jobconnect-mobile']) {
      if (stopping) break;
      const code = await run(['--filter', `@workspace/${name}`, 'run', 'build']);
      if (code) throw new Error(`Build failed: ${name}`);
    }
  } else {
     if (!['all', 'api', 'mobile', 'phone'].includes(mode)) throw new Error('Unknown development command.');
    if (mode !== 'mobile' && (!process.env.DATABASE_URL || process.env.DATABASE_URL.includes('YOUR_PASSWORD'))) {
      throw new Error('Create .env from .env.example and set your local DATABASE_URL first.');
    }
    await initializeConfig();
    checkConfiguration(mode !== 'mobile');
    if (mode !== 'mobile') await checkPort(Number(process.env.API_PORT ?? 8080), 'API');
    if (mode !== 'api') await checkPort(Number(process.env.EXPO_PORT ?? 8081), 'Expo');
    console.log('JobConnect API address: ' + (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080'));
    const jobs = [];
    if (mode !== 'mobile') jobs.push(run(['--filter', '@workspace/api-server', 'run', 'dev'], {
      PORT: process.env.API_PORT ?? '8080', NODE_ENV: 'development',
    }).then(code => stop(code)));
     if (mode !== 'api') jobs.push(run(['--filter', '@workspace/jobconnect-mobile', 'run', mode === 'phone' ? 'dev:phone' : 'dev', '--port', process.env.EXPO_PORT ?? '8081'], {
      EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080',
    }).then(code => stop(code)));
    await Promise.all(jobs);
  }
} catch (error) { console.error(error.message); stop(1); }
