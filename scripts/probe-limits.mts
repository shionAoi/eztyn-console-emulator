// Records what aws-emulator cannot do in client/src/limits.json, using its own error messages.
// Probes create and delete resources, so they only ever run against a disposable container started here.
// Usage: npm run probe:limits  (needs Docker; EMULATOR_IMAGE overrides the image)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const image = process.env.EMULATOR_IMAGE ?? 'aws-emulator:latest';
const port = '9397';
const name = 'eztyn-limits-probe';
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eztyn-limits-'));
process.env.EMULATOR_PORT = port;
process.env.EMULATOR_DATA_DIR = dataDir;
process.env.EMULATOR_ENDPOINT = `https://127.0.0.1:${port}`;
const sdk = await import('../server/src/emulator.ts');

// index.js and app.py, each with a handler that returns 1.
const PACKAGE = Buffer.from('UEsDBBQAAAAAAAAAIQDUwRbnGgAAABoAAAAIAAAAaW5kZXguanNleHBvcnRzLmhhbmRsZXI9YXN5bmMoKT0+MVBLAwQUAAAAAAAAACEAr+LgxBsAAAAbAAAABgAAAGFwcC5weWRlZiBoYW5kbGVyKGUsYyk6IHJldHVybiAxClBLAQIUAxQAAAAAAAAAIQDUwRbnGgAAABoAAAAIAAAAAAAAAAAAAACAAQAAAABpbmRleC5qc1BLAQIUAxQAAAAAAAAAIQCv4uDEGwAAABsAAAAGAAAAAAAAAAAAAACAAUAAAABhcHAucHlQSwUGAAAAAAIAAgBqAAAAfwAAAAAA', 'base64');

type Input = Record<string, unknown>;
interface Failure { name: string; message: string }
const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8' }).trim();

async function attempt(service: string, operation: string, input: Input): Promise<Failure | undefined> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 10_000); });
  try {
    await Promise.race([sdk.call(service, operation, input, 'us-east-1'), timeout]);
  } catch (e) {
    return { name: (e as Error).name, message: String((e as Error).message) };
  } finally {
    clearTimeout(timer);
  }
}

async function pool<T>(jobs: T[], run: (job: T) => Promise<void>) {
  const queue = jobs.values();
  await Promise.all(Array.from({ length: 24 }, async () => { for (const job of queue) await run(job); }));
}

const DUMMY: Record<string, () => unknown> = {
  array: () => [], object: () => ({}), number: () => 1, boolean: () => false, timestamp: () => new Date(), blob: () => new Uint8Array([1]),
};

const operations: Record<string, string[]> = {};
const options: Record<string, Record<string, string>> = {};
const addOperation = (service: string, operation: string) => {
  const list = operations[service] ??= [];
  if (!list.includes(operation)) list.push(operation);
};
const addOption = (service: string, operation: string, field: string, value: string, reason: string) => {
  (options[`${service}/${operation}/${field}`] ??= {})[value] = reason;
};

const missing = ({ name, message }: Failure) =>
  (name === 'NotImplemented' && !/^operation \w+ with /.test(message)) || name === 'UnknownService' || name === 'UnknownOperationException'
  || (name === 'InvalidAction' && /^unknown action/.test(message));

/** The emulator's reason when it refuses this value itself, ignoring ordinary AWS validation of the dummy request. */
function refusal({ name, message }: Failure, field: string, value: string) {
  if (name === 'NotImplemented') return message;
  if (/not supported by the client/.test(message)) return message.split('. ')[0] + '.';
  if (/(this|the) emulator/i.test(message) && message.includes(value)) return message;
  for (const [, at, set] of message.matchAll(/at '([^']+)' failed to satisfy constraint: Member must satisfy enum value set: \[([^\]]*)\]/g)) {
    if (at.split('.')[0].toLowerCase() === field.toLowerCase() && !set.split(/,\s*/).includes(value)) return 'aws-emulator does not recognize this value.';
  }
}

async function probeOptions() {
  const jobs: { service: string; operation: string }[] = [];
  for (const service of sdk.SERVICES) for (const operation of await sdk.operations(service)) jobs.push({ service, operation });
  const values: { service: string; operation: string; field: string; value: string; input: Input }[] = [];
  const working = new Set<string>();
  const incomplete: { service: string; operation: string; field?: string; value?: string; message: string }[] = [];
  await pool(jobs, async ({ service, operation }) => {
    const { fields } = await sdk.requestFields(service, operation);
    const base: Input = {};
    for (const f of fields.filter((f) => f.required)) {
      base[f.name] = f.options ? (f.kind === 'array' ? [f.options[0]] : f.options[0]) : DUMMY[f.kind]?.() ?? 'probe';
    }
    const failure = await attempt(service, operation, base);
    if (!failure) working.add(`${service}/${operation}`);
    // The default of a required enum may be the only value that fails, so try its other values first.
    const broken = !!failure && missing(failure);
    if (broken) incomplete.push({ service, operation, message: failure.message });
    for (const f of fields) if (f.required || !broken) for (const value of f.options ?? []) {
      values.push({ service, operation, field: f.name, value, input: { ...base, [f.name]: f.kind === 'array' ? [value] : value } });
    }
  });
  await pool(values, async ({ service, operation, field, value, input }) => {
    const failure = await attempt(service, operation, input);
    if (!failure) { working.add(`${service}/${operation}`); return; }
    if (missing(failure)) { incomplete.push({ service, operation, field, value, message: failure.message }); return; }
    const reason = refusal(failure, field, value);
    if (reason) addOption(service, operation, field, value, reason);
    // Ordinary validation of a sibling value means the field itself is handled.
    else working.add(`${service}/${operation}/${field}`);
  });
  // Some operations work in general and only lack the part one option needs.
  for (const { service, operation, field, value, message } of incomplete) {
    const works = [operation, `${operation}/${field}`].some((key) => working.has(`${service}/${key}`));
    if (field && value && works) addOption(service, operation, field, value, message);
  }
  for (const { service, operation } of incomplete) {
    if (![...working].some((key) => key === `${service}/${operation}` || key.startsWith(`${service}/${operation}/`))) addOperation(service, operation);
  }
  return { operations: jobs.length, options: values.length };
}

// Functions are stored with any runtime; only an invocation shows which ones run.
async function probeRuntimes() {
  const lambda = (operation: string, input: Input) => sdk.call('lambda', operation, input, 'us-east-1') as Promise<{ State?: string }>;
  const { Role } = await sdk.call('iam', 'CreateRole', { RoleName: 'probe', AssumeRolePolicyDocument: JSON.stringify({
    Version: '2012-10-17', Statement: [{ Effect: 'Allow', Principal: { Service: 'lambda.amazonaws.com' }, Action: 'sts:AssumeRole' }],
  }) }, 'us-east-1') as { Role: { Arn: string } };
  const { fields } = await sdk.requestFields('lambda', 'CreateFunction');
  for (const runtime of fields.find((f) => f.name === 'Runtime')!.options!) {
    if (options['lambda/CreateFunction/Runtime']?.[runtime]) continue;
    const FunctionName = `probe-${runtime.replace(/\W/g, '_')}`;
    await lambda('CreateFunction', { FunctionName, Role: Role.Arn, Runtime: runtime, Code: { ZipFile: PACKAGE },
      Handler: runtime.startsWith('python') ? 'app.handler' : 'index.handler' });
    for (let i = 0; i < 20 && (await lambda('GetFunctionConfiguration', { FunctionName })).State === 'Pending'; i++) {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    const failure = await attempt('lambda', 'Invoke', { FunctionName });
    if (failure) for (const operation of ['CreateFunction', 'UpdateFunctionConfiguration']) addOption('lambda', operation, 'Runtime', runtime, failure.message);
  }
}

const sorted = <T,>(value: Record<string, T>) => Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)));

try {
  docker('run', '-d', '--rm', '--name', name, '--user', `${os.userInfo().uid}:${os.userInfo().gid}`,
    '-e', 'HOME=/home/emulator', '-e', 'EMULATOR_TLS_NAMES=localhost,127.0.0.1', '-e', 'EMULATOR_TELEMETRY=off',
    '-v', `${dataDir}:/home/emulator/.aws/emulator`, '-p', `127.0.0.1:${port}:${port}`, image, '-b', '0.0.0.0', '-p', port);
  for (let i = 0; !(await sdk.health()); i++) {
    if (i === 60) throw new Error('The probe emulator did not start.');
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const emulator = docker('exec', name, 'aws-emulator', '--version').match(/Version: (\S+)/)![1];
  const counts = await probeOptions();
  await probeRuntimes();
  // A dead emulator would otherwise look like one without limits.
  if (!(await sdk.health())) throw new Error('The probe emulator stopped responding; limits.json was not changed.');
  for (const list of Object.values(operations)) list.sort();
  const limits = { emulator, operations: sorted(operations), options: sorted(Object.fromEntries(Object.entries(options).map(([key, value]) => [key, sorted(value)]))) };
  fs.writeFileSync(path.join(import.meta.dirname, '../client/src/limits.json'), JSON.stringify(limits, null, 1) + '\n');
  console.log(`aws-emulator ${emulator}: probed ${counts.operations} operations and ${counts.options} options; `
    + `${Object.values(operations).flat().length} operations and ${Object.values(options).reduce((n, v) => n + Object.keys(v).length, 0)} options do not work.`);
} finally {
  try { docker('rm', '-f', name); } catch { /* never started */ }
  fs.rmSync(dataDir, { recursive: true, force: true });
}
process.exit();
