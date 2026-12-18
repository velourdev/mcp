// Builds the Claude Desktop extension: dist/velour.mcpb.
// The server has no dependencies, so the bundle is the local command, the shared core and the manifest.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const manifest = JSON.parse(readFileSync('mcpb/manifest.json', 'utf8'));
if (manifest.version !== pkg.version) throw new Error(`mcpb/manifest.json is ${manifest.version}, package.json is ${pkg.version}`);

const dir = 'dist/mcpb';
rmSync('dist', { recursive: true, force: true });
mkdirSync(`${dir}/bin`, { recursive: true });
mkdirSync(`${dir}/src`, { recursive: true });
cpSync('mcpb/manifest.json', `${dir}/manifest.json`);
cpSync('mcpb/icon.png', `${dir}/icon.png`);
cpSync('bin/velour-mcp.js', `${dir}/bin/velour-mcp.js`);
cpSync('src/core.js', `${dir}/src/core.js`);
cpSync('LICENSE', `${dir}/LICENSE`);
writeFileSync(`${dir}/package.json`, JSON.stringify({ name: pkg.name, version: pkg.version, type: 'module', license: pkg.license }, null, 2) + '\n');

execFileSync('npx', ['-y', '@anthropic-ai/mcpb@2', 'pack', dir, 'dist/velour.mcpb'], { stdio: 'inherit' });
const sha = createHash('sha256').update(readFileSync('dist/velour.mcpb')).digest('hex');
console.log(`\ndist/velour.mcpb  sha256 ${sha}`);

// The registry entry must carry the hash of the exact file attached to the release.
const server = JSON.parse(readFileSync('server.json', 'utf8'));
for (const p of server.packages) if (p.registryType === 'mcpb') {
  p.identifier = `https://github.com/velourdev/mcp/releases/download/v${pkg.version}/velour.mcpb`;
  p.version = pkg.version;
  p.fileSha256 = sha;
}
writeFileSync('server.json', JSON.stringify(server, null, 2) + '\n');
console.log('server.json updated');
