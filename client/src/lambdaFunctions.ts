export interface FunctionConfig extends Record<string, unknown> {
  FunctionName: string;
  Runtime?: string;
  Handler?: string;
  Role?: string;
  Description?: string;
  Timeout?: number;
  MemorySize?: number;
  LastModified?: string;
  State?: string;
  StateReason?: string;
  LastUpdateStatus?: string;
  LastUpdateStatusReason?: string;
  PackageType?: string;
  RevisionId?: string;
  CodeSha256?: string;
  Version?: string;
  Environment?: { Variables?: Record<string, string>; Error?: { Message?: string } };
  LoggingConfig?: { LogGroup?: string };
}

export function isUpdating(config: FunctionConfig) {
  return config.State === 'Pending' || config.LastUpdateStatus === 'InProgress';
}

type Source = { type: 'zip'; file?: File } | { type: 's3'; bucket: string; key: string; version: string };

function required(value: string, label: string) {
  if (!value?.trim()) throw new Error(`${label} is required.`);
  return value;
}

function revision({ FunctionName, RevisionId }: FunctionConfig) {
  return { FunctionName, ...(RevisionId && { RevisionId }) };
}

async function packageCode(source: Source) {
  if (source.type === 's3') return {
    S3Bucket: required(source.bucket, 'Bucket'),
    S3Key: required(source.key, 'Object key'),
    ...(source.version && { S3ObjectVersion: source.version }),
  };
  if (!source.file?.size) throw new Error('Choose a nonempty .zip file.');
  if (source.file.size > 50 * 1024 * 1024) throw new Error('Choose S3 for ZIP files larger than 50 MB.');
  const bytes = new Uint8Array(await source.file.arrayBuffer());
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 3 || bytes[3] !== 4) {
    throw new Error('Expected a .zip package containing function code.');
  }
  // Encode whole 3-byte groups so only the final chunk can have base64 padding.
  const chunks: string[] = [];
  const size = 3 * 8192;
  for (let i = 0; i < bytes.length; i += size) {
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + size))));
  }
  return { ZipFile: chunks.join('') };
}

export async function deployInput(values: Record<string, string>, source: Source, current?: FunctionConfig) {
  if (current) return { ...revision(current), ...await packageCode(source) };
  const name = required(values.FunctionName, 'Function name');
  if (!/^[\w-]{1,64}$/.test(name)) throw new Error('Use 1–64 letters, numbers, hyphens or underscores for the function name.');
  return {
    FunctionName: name, Role: required(values.Role, 'Execution role'),
    Runtime: required(values.Runtime, 'Runtime'), Handler: required(values.Handler, 'Handler'),
    Code: await packageCode(source),
  };
}

export function configurationInput(current: FunctionConfig, values: Record<string, string>) {
  const changes: Record<string, string | number> = {};
  for (const field of ['Timeout', 'MemorySize'] as const) {
    const text = values[field];
    if (!/^\d+$/.test(text) || !Number.isSafeInteger(Number(text)) || Number(text) < 1) {
      throw new Error(`${field} must be a positive integer.`);
    }
    if (Number(text) !== current[field]) changes[field] = Number(text);
  }
  for (const field of ['Role', 'Runtime', 'Handler', 'Description'] as const) {
    const value = values[field];
    if (value !== undefined && value !== (current[field] ?? '')) {
      changes[field] = field === 'Description' ? value : required(value, field);
    }
  }
  if (!Object.keys(changes).length) throw new Error('No settings changed.');
  return { ...revision(current), ...changes };
}

export function environmentInput(current: FunctionConfig, text: string) {
  if (current.Environment?.Error) throw new Error('Environment variables are unavailable. Refresh before editing.');
  const variables: unknown = JSON.parse(text);
  if (!variables || typeof variables !== 'object' || Array.isArray(variables) ||
      Object.values(variables).some(v => typeof v !== 'string')) {
    throw new Error('Enter a JSON object with string values.');
  }
  return { ...revision(current), Environment: { Variables: variables } };
}

export function publishInput(current: FunctionConfig, description: string) {
  return { ...revision(current), ...(current.CodeSha256 && { CodeSha256: current.CodeSha256 }), ...(description && { Description: description }) };
}

export function versionInput(name: string, version?: string) {
  if (!version || !/^[1-9]\d*$/.test(version)) throw new Error('Select a published version.');
  return { FunctionName: name, Qualifier: version };
}

export function invokeInput(name: string, event: string, version?: string) {
  JSON.parse(event);
  const target = version === undefined ? { FunctionName: name } : versionInput(name, version);
  return { ...target, Payload: event, LogType: 'Tail' };
}
