#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const envPath = path.join(root, '.env');
const envVars = { ...process.env };
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const idx = trimmed.indexOf('=');
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in envVars)) envVars[key] = val;
  }
}

const hashforUrl = (envVars.HASHFOR_BACKEND_URL || 'http://127.0.0.1:3001').replace(/\/+$/, '');
const hashforDir =
  envVars.HASHFOR_BACKEND_DIR || '/Users/test/Desktop/Hashfor email sender nodejs/backend';
const hunterUrl = (envVars.EMAIL_HUNTER_URL || 'http://127.0.0.1:8010').replace(/\/+$/, '');
const finderUrl = (envVars.LEADS_FINDER_URL || 'http://127.0.0.1:7860').replace(/\/+$/, '');

async function isUp(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

const children = [];
const shutdown = (sig) => {
  for (const child of children) {
    if (!child.killed) child.kill(sig);
  }
  process.exit(0);
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

const [campaignUp, hunterUp, finderUp] = await Promise.all([
  isUp(`${hashforUrl}/healthz`),
  isUp(`${hunterUrl}/api/v1/health`),
  isUp(`${finderUrl}/api/health`),
]);

console.log('[BawdicSoft] Service status:');
console.log(`  - Email Hunter API   (${hunterUrl}): ${hunterUp ? 'UP' : 'DOWN (start Docker stack in Email Hunter)'}`);
console.log(`  - Leads Finder API   (${finderUrl}): ${finderUp ? 'UP' : 'DOWN (start leads container in Email Hunter)'}`);
console.log(`  - Campaign Engine    (${hashforUrl}): ${campaignUp ? 'UP' : 'STARTING...'}`);

if (!campaignUp && fs.existsSync(path.join(hashforDir, 'package.json'))) {
  const port = new URL(hashforUrl).port || '3001';
  const backend = spawn('npx', ['next', 'dev', '-p', port], {
    cwd: hashforDir,
    stdio: 'inherit',
    env: envVars,
  });
  children.push(backend);
}

const vite = spawn('npx', ['vite', '--port', '5174'], {
  cwd: root,
  stdio: 'inherit',
  env: envVars,
});
children.push(vite);
vite.on('exit', (code) => {
  for (const child of children) {
    if (child !== vite && !child.killed) child.kill('SIGTERM');
  }
  process.exit(code ?? 0);
});
