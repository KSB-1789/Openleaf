import { cp, mkdir, readdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(projectRoot, 'out');
const appOutputDir = path.join(projectRoot, '.next', 'server', 'app');

async function collectHtmlFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectHtmlFiles(entryPath)));
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      files.push(entryPath);
    }
  }
  return files;
}

function outputPathFor(relativePath) {
  if (relativePath === '_not-found.html') return path.join(outDir, '404.html');
  if (relativePath === 'index.html') return path.join(outDir, 'index.html');
  const withoutExtension = relativePath.slice(0, -'.html'.length);
  return path.join(outDir, withoutExtension, 'index.html');
}

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
await cp(path.join(projectRoot, 'public'), outDir, { recursive: true });
await cp(path.join(projectRoot, '.next', 'static'), path.join(outDir, '_next', 'static'), { recursive: true });

const htmlFiles = await collectHtmlFiles(appOutputDir);
for (const sourcePath of htmlFiles) {
  const relativePath = path.relative(appOutputDir, sourcePath);
  const targetPath = outputPathFor(relativePath);
  await mkdir(path.dirname(targetPath), { recursive: true });
  await cp(sourcePath, targetPath);
}

console.log(`Assembled ${htmlFiles.length} prerendered pages into ${path.relative(projectRoot, outDir)}/`);
