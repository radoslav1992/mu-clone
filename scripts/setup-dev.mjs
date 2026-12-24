// Runs before `npm run dev`: makes a fresh clone runnable with no manual steps.
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// Wrangler refuses to start when the assets directory is missing. Vite serves the client in dev.
if (!existsSync('dist')) mkdirSync('dist');

if (!existsSync('.dev.vars')) {
  const template = readFileSync('.dev.vars.example', 'utf8');
  writeFileSync('.dev.vars', template.replace('JWT_SECRET=', `JWT_SECRET=${randomBytes(32).toString('hex')}`));
  console.log('Created .dev.vars with a random JWT_SECRET.');
}

execSync('npx wrangler d1 migrations apply DB --local', { stdio: 'inherit', env: { ...process.env, CI: '1' } });
