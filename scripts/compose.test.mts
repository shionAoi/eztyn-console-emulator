import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

function run(action: string, state: string) {
  const dir = mkdtempSync(join(tmpdir(), 'eztyn-compose-'));
  try {
    const log = join(dir, 'calls');
    writeFileSync(log, '');
    writeFileSync(join(dir, 'docker'), `#!/bin/sh
echo "$*" >> "$CALLS"
if [ "$1" = container ]; then
  [ "$STATE" != error ] || exit 1
  echo "$STATE"
elif echo "$*" | grep -q 'config --format json'; then
  echo '{"services":{"console":{"volumes":[{"target":"/emulator-data","source":"'$WORK'/data"}]}}}'
fi
`, { mode: 0o755 });
    const result = spawnSync('npm', ['run', '--silent', action], {
      encoding: 'utf8', env: { ...process.env, PATH: dir + ':' + process.env.PATH, CALLS: log, STATE: state, WORK: dir,
        DOCKER_CONTEXT: '', DOCKER_HOST: 'unix://' + join(dir, 'no-daemon.sock'),
        EMULATOR_HOST_DIR: join(dir, 'data') },
    });
    return { status: result.status, error: result.stderr, calls: readFileSync(log, 'utf8').trim().split('\n') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('up and down only target the console for a running standalone emulator', () => {
  for (const action of ['up', 'down']) {
    const { status, calls } = run(action, 'running');
    assert.equal(status, 0);
    assert.equal(calls[0], 'container ls -a --filter name=^/aws-emulator$ --format {{.State}}');
    assert.deepEqual(calls.slice(1), [`compose -f docker-compose.yml ${action === 'up' ? 'up --build -d --no-deps console' : 'down console'}`]);
  }
});

test('without a standalone container, up and down use the full stack', () => {
  for (const action of ['up', 'down']) {
    const { status, calls } = run(action, '');
    assert.equal(status, 0);
    assert.equal(calls.at(-1), `compose -f docker-compose.yml -f docker-compose.managed.yml ${action === 'up' ? 'up --build -d' : 'down'}`);
  }
});

test('a stopped emulator is not started or replaced', () => {
  const result = run('up', 'exited');
  assert.notEqual(result.status, 0);
  assert.match(result.error, /aws-emulator.*exited/);
  assert.equal(result.calls.length, 1);
});

test('a failed Docker lookup never means the emulator is absent', () => {
  for (const action of ['up', 'down']) {
    const result = run(action, 'error');
    assert.notEqual(result.status, 0);
    assert.equal(result.calls.length, 1);
  }
});
