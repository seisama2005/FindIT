import { cpSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicRoot = path.join(projectRoot, 'public');

rmSync(publicRoot, { recursive: true, force: true });
mkdirSync(publicRoot, { recursive: true });
cpSync(path.join(projectRoot, 'index.html'), path.join(publicRoot, 'index.html'));
cpSync(path.join(projectRoot, 'src'), path.join(publicRoot, 'src'), {
  recursive: true,
  force: true
});
