export interface RequestField {
  name: string;
  kind: 'array' | 'object' | 'boolean' | 'number' | 'string' | 'timestamp' | 'blob' | 'json';
  required: boolean;
  sensitive: boolean;
  members?: string[];
  /** Predefined values, for enum fields and arrays of enums. */
  options?: string[];
}

export function parseRequest(value: string): Record<string, unknown> {
  const parsed = JSON.parse(value || '{}');
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Enter a JSON object.');
  return parsed;
}

export function editField(input: Record<string, unknown>, name: string, kind: RequestField['kind'], text: string) {
  const next = { ...input };
  if (!text) {
    delete next[name];
    return next;
  }

  let value: unknown = text;
  switch (kind) {
    case 'number':
      value = Number(text);
      if (!text.trim() || !Number.isFinite(value)) throw new Error('Enter a valid number.');
      break;
    case 'boolean':
      value = text === 'true';
      break;
    case 'array':
      value = JSON.parse(text);
      if (!Array.isArray(value)) throw new Error('Enter a JSON array.');
      break;
    case 'object':
      value = parseRequest(text);
      break;
    case 'json':
      value = JSON.parse(text);
      break;
  }
  return { ...next, [name]: value };
}
