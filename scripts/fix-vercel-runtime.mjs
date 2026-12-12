// @astrojs/vercel v7 only knows Node 18/20 and falls back to "nodejs18.x",
// which Vercel rejects. Rewrite every function's runtime to match package.json "engines".
import fs from 'node:fs';
import path from 'node:path';

const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf-8'));
const major = String(pkg.engines?.node ?? '').match(/\d+/)?.[0];
const runtime = major ? `nodejs${major}.x` : null;

const functionsDir = path.resolve(process.cwd(), '.vercel/output/functions');

if (!runtime) {
  console.log('[fix-vercel-runtime] No "engines.node" in package.json. Skipping.');
} else if (!fs.existsSync(functionsDir)) {
  console.log('[fix-vercel-runtime] No .vercel/output/functions directory found. Skipping.');
} else {
  let count = 0;
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const full = path.join(dir, entry.name);
      if (!entry.name.endsWith('.func')) {
        walk(full);
        continue;
      }
      const configPath = path.join(full, '.vc-config.json');
      if (!fs.existsSync(configPath)) continue;
      const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      if (config.runtime?.startsWith('nodejs') && config.runtime !== runtime) {
        console.log(`[fix-vercel-runtime] ${entry.name}: ${config.runtime} -> ${runtime}`);
        config.runtime = runtime;
        fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
        count++;
      }
    }
  };
  walk(functionsDir);
  console.log(`[fix-vercel-runtime] Updated ${count} function config(s) to ${runtime}.`);
}
