import fs from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { createRequire } from 'node:module';
import * as protocols from '@aws-sdk/core/protocols';
import { describeInput, enumOptions } from './schema.js';

type SdkModule = Record<string, unknown>;
type AnyClient = { send(command: unknown): Promise<unknown>; destroy(): void };
type ClientCtor = new (config: Record<string, unknown>) => AnyClient;
type CommandCtor = new (input: unknown) => unknown;

// Every installed @aws-sdk/client-<name> is a service; <name> is its id (e.g. "cloudwatch-logs").
const require = createRequire(import.meta.url);
const pkg = require('../package.json') as { dependencies: Record<string, string> };
export const SERVICES = Object.keys(pkg.dependencies)
  .filter((d) => d.startsWith('@aws-sdk/client-'))
  .map((d) => d.slice('@aws-sdk/client-'.length))
  .sort();

// aws-emulator speaks each service's original wire protocol; newer SDK releases moved some services to another one.
const PROTOCOL_OVERRIDES: Record<string, keyof typeof protocols> = { athena: 'AwsJson1_1Protocol' };

const modules = new Map<string, Promise<SdkModule>>();
function sdk(service: string): Promise<SdkModule> {
  if (!SERVICES.includes(service)) throw new BadRequest(`Unknown service "${service}"`);
  let mod = modules.get(service);
  if (!mod) {
    mod = import(`@aws-sdk/client-${service}`) as Promise<SdkModule>;
    modules.set(service, mod);
  }
  return mod;
}

const port = process.env.EMULATOR_PORT ?? '9297';
export const ENDPOINT = process.env.EMULATOR_ENDPOINT ?? `https://127.0.0.1:${port}`;
const dataDir = (process.env.EMULATOR_DATA_DIR ?? '~/.aws/emulator').replace(/^~(?=\/|$)/, os.homedir());
const caPath = path.join(dataDir, port, 'ca.pem');
const credPath = path.join(dataDir, port, 'emulator_credentials');

const mtime = (p: string) => {
  try { return fs.statSync(p).mtimeMs; } catch { return 0; }
};

function readCredentials() {
  if (!fs.existsSync(credPath)) return undefined;
  const values: Record<string, string> = {};
  let section = '';
  for (const line of fs.readFileSync(credPath, 'utf8').split(/\r?\n/)) {
    const header = line.match(/^\s*\[(.+)\]\s*$/);
    if (header) { section = header[1]; continue; }
    const kv = line.match(/^\s*([\w.]+)\s*=\s*(.*?)\s*$/);
    if (kv && (section === 'default' || !values.aws_access_key_id)) values[kv[1]] = kv[2];
  }
  if (!values.aws_access_key_id || !values.aws_secret_access_key) return undefined;
  return {
    accessKeyId: values.aws_access_key_id,
    secretAccessKey: values.aws_secret_access_key,
    sessionToken: values.aws_session_token,
  };
}

interface State { key: string; agent: https.Agent; auth: boolean; credentials: object; clients: Map<string, AnyClient> }
let state: State | undefined;

// Reloads CA and credentials whenever aws-emulator rewrites them (it does on every restart).
function load(): State {
  const key = `${mtime(caPath)}:${mtime(credPath)}`;
  if (state?.key === key) return state;
  reset();
  const creds = readCredentials();
  state = {
    key,
    agent: new https.Agent({ ca: fs.existsSync(caPath) ? fs.readFileSync(caPath) : undefined, keepAlive: true }),
    auth: !!creds,
    // `--auth off`: the emulator accepts any signature, so dummy keys are enough.
    credentials: creds ?? { accessKeyId: 'EMULATORAUTHOFF', secretAccessKey: 'auth-off' },
    clients: new Map(),
  };
  return state;
}

export function reset() {
  state?.clients.forEach((c) => c.destroy());
  state?.agent.destroy();
  state = undefined;
}

async function getClient(service: string, region: string): Promise<AnyClient> {
  const mod = await sdk(service);
  const s = load();
  const id = `${service}:${region}`;
  let client = s.clients.get(id);
  if (!client) {
    const Ctor = Object.entries(mod).find(([k]) => /^[A-Z]\w*Client$/.test(k))?.[1] as ClientCtor;
    client = new Ctor({
      region,
      endpoint: ENDPOINT,
      credentials: s.credentials,
      requestHandler: new NodeHttpHandler({ httpsAgent: s.agent }),
      forcePathStyle: true,
      disableHostPrefix: true,
      ...(PROTOCOL_OVERRIDES[service] && { protocol: protocols[PROTOCOL_OVERRIDES[service]] }),
    });
    s.clients.set(id, client);
  }
  return client;
}

function isCommand(mod: SdkModule, key: string) {
  return key.endsWith('Command') && key !== '$Command' && typeof mod[key] === 'function';
}

export async function operations(service: string): Promise<string[]> {
  const mod = await sdk(service);
  return Object.keys(mod)
    .filter((k) => isCommand(mod, k))
    .map((k) => k.slice(0, -'Command'.length))
    .sort();
}

export async function operationSchema(service: string, operation: string) {
  const mod = await sdk(service);
  commandFor(mod, service, operation);
  return describeInput(mod[`${operation}$`]);
}

/** Input fields for request forms, with the predefined values of enum fields. */
export async function requestFields(service: string, operation: string) {
  const { fields, shape } = await operationSchema(service, operation);
  if (!shape) return { fields };
  const dir = path.join(path.dirname(require.resolve(`@aws-sdk/client-${service}/package.json`)), 'dist-types/ts3.4/models');
  // Without type declarations, fields fall back to free text.
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.startsWith('models_')) : [];
  const types = files.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  const options = enumOptions(await sdk(service), types, shape);
  return { fields: fields.map((f) => ({ ...f, options: options[f.name] })) };
}

export class BadRequest extends Error { statusCode = 400; name = 'BadRequest'; }

const RELOAD_ERRORS = /UnrecognizedClient|InvalidSignature|SignatureDoesNotMatch|InvalidClientTokenId|InvalidAccessKeyId|ExpiredToken|CERT|SELF_SIGNED|ECONNRESET|ECONNREFUSED|EPROTO/;

function commandFor(mod: SdkModule, service: string, operation: string) {
  const key = `${operation}Command`;
  if (!isCommand(mod, key)) throw new BadRequest(`Unknown operation "${operation}" for ${service}`);
  return mod[key] as CommandCtor;
}

export async function call(service: string, operation: string, input: unknown, region: string, retried = false): Promise<unknown> {
  const Command = commandFor(await sdk(service), service, operation);
  try {
    return await (await getClient(service, region)).send(new Command(input ?? {}));
  } catch (e) {
    const err = e as { name?: string; code?: string };
    if (!retried && RELOAD_ERRORS.test(`${err.name} ${err.code}`)) {
      reset();
      return call(service, operation, input, region, true);
    }
    throw e;
  }
}

export function health(): Promise<boolean> {
  const { agent } = load();
  return new Promise((resolve) => {
    const req = https.get(`${ENDPOINT}/__admin/health`, { agent, timeout: 3000 }, (res) => {
      let body = '';
      res.on('data', (d) => (body += d));
      res.on('end', () => resolve(res.statusCode === 200 && body.trim() === 'ok'));
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => { reset(); resolve(false); });
  });
}

export const authEnabled = () => load().auth;
