// The SDK expects byte arrays for B and BS, whereas DynamoDB JSON uses base64.
function bytes(value: unknown) {
  if (typeof value !== 'string' || Buffer.from(value, 'base64').toString('base64') !== value) {
    throw Object.assign(new Error('Invalid base64 binary value'), { statusCode: 400 });
  }
  return Buffer.from(value, 'base64');
}

export function decodeAttributes(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decodeAttributes);
  if (value === null || typeof value !== 'object') return value;
  const entries = Object.entries(value);
  if (entries.length === 1) {
    const [tag, data] = entries[0];
    if (tag === 'B' && typeof data === 'string') return { B: bytes(data) };
    if (tag === 'BS' && Array.isArray(data)) return { BS: data.map(bytes) };
  }
  return Object.fromEntries(entries.map(([key, data]) => [key, decodeAttributes(data)]));
}

export function encodeAttributes(value: unknown): unknown {
  if (value instanceof Uint8Array) return Buffer.from(value).toString('base64');
  if (Array.isArray(value)) return value.map(encodeAttributes);
  if (value === null || typeof value !== 'object' || value instanceof Date) return value;
  return Object.fromEntries(Object.entries(value).map(([key, data]) => [key, encodeAttributes(data)]));
}

export function decodeLambda(operation: string, input: unknown): unknown {
  if (!input || typeof input !== 'object') return input;
  if (operation === 'CreateFunction' && 'Code' in input) {
    return { ...input, Code: decodeLambda('UpdateFunctionCode', input.Code) };
  }
  if (operation === 'UpdateFunctionCode' && 'ZipFile' in input && typeof input.ZipFile === 'string') {
    return { ...input, ZipFile: bytes(input.ZipFile) };
  }
  return input;
}

// JSON has no byte arrays or Date type. Normalize only fields the SDK marks as such.
export function sdkInput(input: unknown, fields: { name: string; kind: string }[]) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return input;
  const unknown = Object.keys(input).filter(key => !fields.some(field => field.name === key));
  if (unknown.length) {
    // An ignored selector can turn a version-specific operation into a different mutation.
    throw Object.assign(new Error('Unknown request fields (case-sensitive): ' + unknown.join(', ')), { statusCode: 400 });
  }
  const result: Record<string, unknown> = { ...input };
  for (const { name, kind } of fields) {
    const value = result[name];
    if (kind === 'blob' && typeof value === 'string') result[name] = Buffer.from(value);
    if (kind === 'timestamp' && (typeof value === 'string' || typeof value === 'number')) {
      const date = new Date(value);
      if (Number.isNaN(date.valueOf())) {
        throw Object.assign(new Error('Invalid timestamp for ' + name), { statusCode: 400 });
      }
      result[name] = date;
    }
  }
  return result;
}
