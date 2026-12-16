// Run from the repository root after a full npm ci. No network or package scripts.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n').trimEnd();
const packages = JSON.parse(read('package-lock.json')).packages;
const texts = new Map();
const rows = [];
let metadataOnly = 0;

function record(text, source) {
  if (!text) throw new Error('Empty notice: ' + source);
  if (!texts.has(text)) texts.set(text, { id: texts.size + 1, sources: [] });
  const entry = texts.get(text);
  entry.sources.push(source);
  return entry.id;
}

const mit = read('LICENSE');
record(mit, 'EZTYN CONSOLE SIMULATOR — original code only');
record(read('client/public/fonts/LICENSE.txt'), 'Inter — Regular, SemiBold and Bold');
record(read('client/public/LUCIDE-LICENSE.txt'), 'Lucide 1.61.0 — including Feather-derived artwork');

// These distributions declare their license but omit a standalone license file.
const fallback = {
  '@aws-sdk/credential-provider-http': '@aws-sdk/client-s3',
  '@aws-sdk/credential-provider-login': '@aws-sdk/client-s3',
  '@aws-sdk/nested-clients': '@aws-sdk/client-s3',
  '@esbuild/linux-x64': 'esbuild',
  '@rolldown/binding-linux-x64-gnu': 'rolldown',
};

for (const [path, pkg] of Object.entries(packages)) {
  if (!path.includes('node_modules/') || pkg.link) continue;
  const name = path.split('node_modules/').at(-1);
  const label = name + '@' + pkg.version;
  if (!pkg.license) throw new Error('Missing license: ' + label);
  let evidence;
  if (!existsSync(path + '/package.json')) {
    if (!pkg.optional) throw new Error('Missing required package: ' + path);
    metadataOnly++;
    evidence = 'Lockfile only';
  } else {
    const local = JSON.parse(read(path + '/package.json'));
    if (local.name !== name || local.version !== pkg.version || local.license !== pkg.license)
      throw new Error('Manifest mismatch: ' + path);
    const files = readdirSync(path, { withFileTypes: true }).filter(entry =>
      entry.isFile() && /licen[cs]e|notice|copying|copyright/i.test(entry.name)).map(entry => entry.name).sort();
    if (files.length) {
      evidence = files.map(file => record(read(path + '/' + file), label + ' — ' + file)).join(', ');
    } else if (name === 'abstract-logging') {
      const terms = mit.replace(/^Copyright .*$/m, 'Author: James Sumners (package metadata)\nLicense reference: http://jsumners.mit-license.org/');
      evidence = 'Declared MIT, standard terms ' + record(terms, label + ' — README and manifest');
    } else {
      const parent = fallback[name];
      const source = 'node_modules/' + parent;
      if (!parent || packages[source].license !== pkg.license ||
          (pkg.license === 'MIT' && packages[source].version !== pkg.version))
        throw new Error('Review omitted license: ' + path);
      const file = readdirSync(source).find(n => /^LICENSE(\.md)?$/i.test(n));
      evidence = 'Declared; shared text ' + record(read(source + '/' + file), label + ' — terms via ' + parent);
    }
  }
  rows.push('| `' + label + '` | ' + pkg.license + ' | ' + evidence + ' |');
}

const intro = `# Third-party notices

The [MIT license](LICENSE) covers original EZTYN CONSOLE SIMULATOR code, not third-party
software, fonts, artwork, trademarks, or emulator distributions. No trademark rights are granted.

## Bundled material

- Inter Regular, SemiBold and Bold: [SIL Open Font License 1.1](client/public/fonts/LICENSE.txt).
- Lucide 1.61.0 paths in client/src/artwork.ts: [ISC and Feather MIT notices](client/public/LUCIDE-LICENSE.txt).
- Cloudscape and AWS SDK packages: see the inventory and the preserved upstream license,
  NOTICE and third-party files below. Cloudscape global styles include Open Sans.
- The EZTYN mark was supplied for this project and is not offered as reusable MIT artwork.

## Reading the inventory

[Full license texts and credits](client/public/licenses.txt) ship at /licenses.txt in the console.
Numbers refer to sections in that file. Identical texts are grouped without removing source credits.
This snapshot covers ${rows.length} npm lockfile entries (including development tools and nested copies).
${rows.length - metadataOnly} installed manifests matched their locked name, version and license.
The other ${metadataOnly} optional entries were not installed; their declarations are not proof of package contents.
Shared texts are identified separately where a package omitted a license file.
The inventory is not a claim that every listed package ships in the browser.

Run \`node scripts/notices.mjs\` from the root after a full Linux x64 GNU install to refresh both files.
Review other platform binaries and any new license exceptions before distribution.
Lightning CSS and its native bindings are MPL-2.0 build tools; if redistributed,
provide the corresponding covered source for the exact release under its applicable terms.

## External distributions

The Dockerfiles reference Node on Alpine, Amazon Linux, and an independently downloaded
[emulator](https://aws.amazon.com/products/developer-tools/emulator/). They are not licensed by this repository.
The emulator publisher describes CC0-1.0 source with Apache-2.0 vendor exceptions.
Inspect each actual image, RPM and any override separately before redistribution; floating versions
and OS packages are not covered by this npm inventory.

## npm inventory

| Package and version | Declared license | Text sections or evidence |
| --- | --- | --- |`;
writeFileSync('THIRD_PARTY_NOTICES.md', intro + '\n' + rows.join('\n') + '\n');
const appendix = [...texts].map(([text, { id, sources }]) =>
  '=== ' + id + ' ===\n' + sources.join('\n') + '\n\n' + text).join('\n\n');
writeFileSync('client/public/licenses.txt', appendix + '\n');
console.log({ entries: rows.length, metadataOnly, texts: texts.size });
