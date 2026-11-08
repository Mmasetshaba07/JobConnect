import { spawn } from 'node:child_process';
process.env.NODE_ENV = 'development';
function execute(args) {
  return spawn(process.execPath, args, { stdio: 'inherit', env: process.env });
}
let child = execute(['build.mjs']);
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { stopping = true; child?.kill(signal); });
child.on('exit', code => {
  if (stopping) return;
  if (code) { process.exitCode = code; return; }
  child = execute(['--enable-source-maps', 'dist/index.mjs']);
  child.on('exit', code => { process.exitCode = code ?? 0; });
  child.on('error', error => { console.error(error.message); process.exitCode = 1; });
});
child.on('error', error => { console.error(error.message); process.exitCode = 1; });
