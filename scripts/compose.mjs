import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

function docker(args, capture = false) {
  return execFileSync('docker', args, {
    encoding: 'utf8',
    stdio: ['inherit', capture ? 'pipe' : 'inherit', 'inherit'],
    // A change of mode must never remove services absent from the selected file.
    env: { ...process.env, COMPOSE_REMOVE_ORPHANS: 'false' },
  })?.trim();
}

function compose(action) {
  if (action !== 'up' && action !== 'down') throw new Error('Expected up or down.');
  const state = docker(['container', 'ls', '-a', '--filter', 'name=^/aws-emulator$', '--format', '{{.State}}'], true);
  const args = ['compose', '-f', 'docker-compose.yml'];
  if (state) {
    if (action === 'up' && state !== 'running') {
      throw new Error(`aws-emulator exists but is ${state}. Start it yourself before running npm run up.`);
    }
    console.log('External aws-emulator detected. Managing only the EZTYN console.');
    docker([...args, ...(action === 'up' ? ['up', '--build', '-d', '--no-deps', 'console'] : ['down', 'console'])]);
    return;
  }

  console.log('No standalone aws-emulator found. Managing the EZTYN stack.');
  args.push('-f', 'docker-compose.managed.yml');
  if (action === 'down') return docker([...args, 'down']);

  // Let Compose resolve .env, tilde expansion and relative bind paths.
  const config = JSON.parse(docker([...args, 'config', '--format', 'json'], true));
  const data = config.services.console.volumes.find(volume => volume.target === '/emulator-data');
  mkdirSync(data.source, { recursive: true });
  docker([...args, 'up', '--build', '-d']);
}

try {
  compose(process.argv[2]);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
