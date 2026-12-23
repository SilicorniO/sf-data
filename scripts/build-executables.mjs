// scripts/build-executables.mjs
//
// Packages `sfdata` and `sfdataui` as single-file executables. Run after `npm run build`.
//
// Each entry is bundled and minified with esbuild into dist/bundle/ (dependencies included),
// then pkg packages that file plus the assets read at runtime, compressed and as plain source
// (no V8 bytecode), with only the better-sqlite3 prebuild for the binary's own platform.
// Nothing is resolved from node_modules at runtime: pkg ships the whole `files` list of every
// package it walks into, which for better-sqlite3 alone is every platform's prebuild plus the
// SQLite sources.
//
// dist/bundle/ sits one level below dist/ like dist/cli and dist/daemon do, so the `__dirname`
// lookups for ../ai, ../web and ../../package.json resolve the same as in the unbundled build.
import { build } from 'esbuild';
import { execFileSync } from 'child_process';
import { copyFileSync, mkdirSync, rmSync, statSync, writeFileSync } from 'fs';
import { createRequire } from 'module';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const rootDirectory = resolve(scriptDirectory, '..');
const bundleDirectory = resolve(rootDirectory, 'dist', 'bundle');
// src/io/NativeModuleLoader.ts looks for the prebuild here, next to the bundle.
const prebuildDirectory = resolve(bundleDirectory, 'prebuilds');
const outputDirectory = resolve(rootDirectory, 'dist-exec');
// pkg resolves asset globs relative to the config file, so it lives in the repo root.
const configPath = resolve(rootDirectory, 'temp-pkg-config.json');
const require = createRequire(import.meta.url);
const pkgBin = require.resolve('@yao-pkg/pkg/lib-es5/bin.js');
const prebuildSourceDirectory = resolve(
  dirname(require.resolve('better-sqlite3/package.json')),
  'prebuilds'
);

const TARGETS = [
  { target: 'node22-win-x64', suffix: 'win-x64.exe', prebuild: 'win32-x64.node' },
  { target: 'node22-linux-x64', suffix: 'linux-x64', prebuild: 'linux-x64.node' },
  { target: 'node22-macos-arm64', suffix: 'macos-arm64', prebuild: 'darwin-arm64.node' },
];

// `sfdataui` runs pipelines by re-launching itself on the CLI entry (resolveCliInvocation in
// src/daemon/Server.ts), so its binary carries the Index bundle as well.
const EXECUTABLES = [
  { name: 'sf-data', entry: 'Index.js', scripts: ['Index.js'] },
  { name: 'sf-data-ui', entry: 'IndexUi.js', scripts: ['IndexUi.js', 'Index.js'] },
];

rmSync(bundleDirectory, { recursive: true, force: true });
mkdirSync(outputDirectory, { recursive: true });

await build({
  entryPoints: [
    resolve(rootDirectory, 'dist', 'Index.js'),
    resolve(rootDirectory, 'dist', 'IndexUi.js'),
  ],
  outdir: bundleDirectory,
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  minify: true,
  logLevel: 'error',
});

try {
  for (const { target, suffix, prebuild } of TARGETS) {
    rmSync(prebuildDirectory, { recursive: true, force: true });
    mkdirSync(prebuildDirectory, { recursive: true });
    copyFileSync(resolve(prebuildSourceDirectory, prebuild), resolve(prebuildDirectory, prebuild));
    for (const { name, entry, scripts } of EXECUTABLES) {
      const config = {
        scripts: scripts.map(script => `dist/bundle/${script}`),
        assets: [
          'package.json',
          'dist/ai/**/*',
          'dist/web/**/*',
          `dist/bundle/prebuilds/${prebuild}`,
        ],
      };
      writeFileSync(configPath, JSON.stringify(config, null, 2));
      const outputPath = resolve(outputDirectory, `${name}-${suffix}`);
      execFileSync(process.execPath, [
        pkgBin,
        resolve(bundleDirectory, entry),
        '--config', configPath,
        '--targets', target,
        '--output', outputPath,
        '--compress', 'Brotli',
        '--no-bytecode',
        '--public',
      ], { cwd: rootDirectory, stdio: 'inherit' });
      const megabytes = statSync(outputPath).size / (1024 * 1024);
      console.log(`Built dist-exec/${name}-${suffix} (${megabytes.toFixed(1)} MB)`);
    }
  }
} finally {
  rmSync(configPath, { force: true });
}
