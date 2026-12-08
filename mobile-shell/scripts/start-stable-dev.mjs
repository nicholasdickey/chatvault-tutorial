import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const localEnv = path.join(root, '.env.local');
if (existsSync(localEnv)) process.loadEnvFile(localEnv);
const configured = process.env.MOBILE_DEV_TUNNEL_URL;
let publicUrl;
try {
  const url = new URL(configured);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash || url.pathname !== '/' || !url.hostname.includes('.')) throw new Error();
  publicUrl = url.origin;
} catch {
  console.error('Set MOBILE_DEV_TUNNEL_URL in mobile-shell/.env.local to the fixed HTTPS domain listed at https://dashboard.ngrok.com/domains. Do not use an Expo or temporary tunnel URL.');
  process.exit(1);
}
const port = Number(process.env.MOBILE_DEV_PORT || 8081);
if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  console.error('MOBILE_DEV_PORT must be an integer between 1024 and 65535.');
  process.exit(1);
}
try {
  await fetch(`http://127.0.0.1:${port}/status`, { signal: AbortSignal.timeout(1000) });
  console.error(`Port ${port} already has a server. Stop that Metro session before starting stable Dev, or set MOBILE_DEV_PORT to an unused port.`);
  process.exit(1);
} catch { /* Port is available; Expo will also check before binding. */ }
const children = [];
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) if (child.exitCode === null) child.kill('SIGTERM');
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
function launch(command, args, env = process.env) {
  const child = spawn(command, args, { cwd: root, env, stdio: 'inherit' });
  children.push(child);
  child.on('error', error => { console.error(`Could not start ${path.basename(command)}: ${error.code || 'process error'}`); stop(1); });
  child.on('exit', code => { if (!stopping) stop(code || 1); });
  return child;
}
const legacyConfig = path.join(homedir(), '.ngrok2', 'ngrok.yml');
const configPath = process.env.NGROK_CONFIG || (existsSync(legacyConfig) ? legacyConfig : null);
console.log(`Stable Dev address: ${publicUrl}\nUse this same address in the Dev app after every restart. Keep this terminal running. Ctrl+C stops Metro and ngrok.`);
launch('ngrok', ['http', String(port), '--url', publicUrl, ...(configPath ? ['--config', configPath] : [])]);
launch(process.execPath, [path.join(root, 'node_modules/expo/bin/cli'), 'start', '--dev-client', '--localhost', '--port', String(port)], {
  ...process.env, APP_VARIANT: 'development', EXPO_PACKAGER_PROXY_URL: publicUrl,
});
