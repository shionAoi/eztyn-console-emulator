import { marshall, NumberValueImpl } from '@aws-sdk/util-dynamodb';

// The BFF represents binary attributes as base64 and numbers as decimal strings.
type Attribute = { S: string } | { N: string } | { B: string } | { BOOL: boolean } | { NULL: true }
  | { SS: string[] } | { NS: string[] } | { BS: string[] } | { M: Item } | { L: Attribute[] };
export interface Item { [name: string]: Attribute }
type Key = { name: string; type: 'S' | 'N' | 'B' };
export interface DataSource { index?: string; pk: Key; sk?: Key }
interface Comparison { op: string; value: string; end?: string }
export interface Filter extends Comparison { name: string; type: Key['type'] | 'BOOL' }
interface Criteria { partition?: string; sort?: Comparison; descending?: boolean; filters?: Filter[] }

const number = /^-?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/;
function validScalar(type: string, value: unknown) {
  if (typeof value !== 'string') return false;
  if (type === 'S') return true;
  if (type === 'N') return number.test(value);
  if (type === 'B') {
    try { return btoa(atob(value)) === value; } catch { return false; }
  }
  return false;
}

function scalar(type: Filter['type'], value: string): Attribute {
  if (type === 'BOOL' && ['true', 'false'].includes(value)) return { BOOL: value === 'true' };
  if (!validScalar(type, value)) throw new Error('Enter a valid ' + (type === 'B' ? 'base64 value' : type === 'BOOL' ? 'boolean (true or false)' : 'number') + '.');
  return { [type]: value } as Attribute;
}

export const sortOps = ['=', '<', '<=', '>', '>=', 'BETWEEN', 'begins_with'];
export const filterOps = [...sortOps, '<>', 'contains', 'attribute_exists', 'attribute_not_exists'];

export function readRequest(table: string, source: DataSource, criteria: Criteria) {
  const input: Record<string, unknown> = { TableName: table, Limit: 200 };
  const names: Record<string, string> = {};
  const values: Item = {};
  const { partition, sort, descending, filters } = criteria;
  if (source.index) input.IndexName = source.index;
  if (partition !== undefined) {
    if (!partition) throw new Error('Enter a partition key.');
    names['#pk'] = source.pk.name;
    values[':pk'] = scalar(source.pk.type, partition);
    let condition = '#pk = :pk';
    if (sort?.op) {
      if (!source.sk || !sortOps.includes(sort.op) || !sort.value) throw new Error('Enter a valid sort key condition.');
      if (source.sk.type === 'N' && sort.op === 'begins_with') throw new Error('A number cannot use begins_with.');
      names['#sk'] = source.sk.name;
      values[':sk'] = scalar(source.sk.type, sort.value);
      condition += sort.op === 'begins_with' ? ' AND begins_with(#sk, :sk)' : ' AND #sk ' + sort.op + ' :sk';
      if (sort.op === 'BETWEEN') {
        if (!sort.end) throw new Error('Enter the upper sort key bound.');
        values[':end'] = scalar(source.sk.type, sort.end);
        condition += ' AND :end';
      }
    }
    input.KeyConditionExpression = condition;
    if (descending) input.ScanIndexForward = false;
  }
  if (filters?.length) input.FilterExpression = filters.map(({ name, type, op, value, end }, i) => {
    if (!name || !filterOps.includes(op)) throw new Error('Enter an attribute name and filter condition.');
    if (partition !== undefined && (name === source.pk.name || name === source.sk?.name)) {
      throw new Error('Use the query key fields instead of a filter on ' + name + '.');
    }
    names['#f' + i] = name;
    if (op.startsWith('attribute_')) return `${op}(#f${i})`;
    values[':f' + i] = scalar(type, value);
    if (op === 'contains' || op === 'begins_with') return `${op}(#f${i}, :f${i})`;
    if (op === 'BETWEEN') {
      if (!end) throw new Error('Enter the upper filter bound.');
      values[':to' + i] = scalar(type, end);
      return `#f${i} BETWEEN :f${i} AND :to${i}`;
    }
    return `#f${i} ${op} :f${i}`;
  }).join(' AND ');
  if (Object.keys(names).length) input.ExpressionAttributeNames = names;
  if (Object.keys(values).length) input.ExpressionAttributeValues = values;
  return { operation: partition === undefined ? 'Scan' : 'Query', input };
}

interface Result { Items?: Item[]; LastEvaluatedKey?: Item; ScannedCount?: number }
export async function readPage(request: ReturnType<typeof readRequest>, cursor: Item | undefined,
  send: (operation: string, input: object) => Promise<Result>) {
  const result = await send(request.operation, cursor ? { ...request.input, ExclusiveStartKey: cursor } : request.input);
  const next = result.LastEvaluatedKey;
  if (next && cursor && JSON.stringify(next) === JSON.stringify(cursor)) {
    throw new Error(request.operation + ' repeated a page. Refresh the results.');
  }
  return {
    items: result.Items ?? [], evaluated: result.ScannedCount,
    cursor: next && Object.keys(next).length ? next : undefined,
  };
}

function validAttribute(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 1) return false;
  const [[type, data]] = Object.entries(value);
  if (type === 'BOOL') return typeof data === 'boolean';
  if (type === 'NULL') return data === true;
  if (type === 'L') return Array.isArray(data) && data.every(validAttribute);
  if (type === 'M') return validItem(data);
  if (['SS', 'NS', 'BS'].includes(type)) return Array.isArray(data) && data.length > 0 &&
    new Set(data).size === data.length && data.every(v => validScalar(type[0], v));
  return validScalar(type, data);
}

function validItem(value: unknown): value is Item {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.entries(value).every(([key, attr]) => key && validAttribute(attr));
}

export function parseItem(text: string, typed: boolean): Item {
  const data = JSON.parse(text, (_key: string, value: unknown, context?: { source?: string }) => {
    if (typed || typeof value !== 'number') return value;
    // Use the original number token, not the rounded JavaScript number.
    if (context?.source) return NumberValueImpl.from(context.source);
    if (!Number.isSafeInteger(value)) throw new Error('Use DynamoDB JSON for decimal or large numbers in this browser.');
    return value;
  });
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Enter a JSON object.');
  const item = typed ? data : marshall(data);
  if (!validItem(item)) throw new Error('Use one valid DynamoDB type per attribute, with quoted numbers and base64 binary values.');
  return item;
}

// Only offer plain JSON if it can be re-opened without changing the stored types.
function plain(value: Attribute): unknown {
  if ('S' in value) return value.S;
  if ('BOOL' in value) return value.BOOL;
  if ('NULL' in value) return null;
  if ('N' in value && String(Number(value.N)) === value.N && Math.abs(Number(value.N)) <= Number.MAX_SAFE_INTEGER) return Number(value.N);
  if ('M' in value) return Object.fromEntries(Object.entries(value.M).map(([k, v]) => [k, plain(v)]));
  if ('L' in value) return value.L.map(plain);
  throw new Error('This item requires DynamoDB JSON.');
}

export function plainJson(item: Item) {
  try { return JSON.stringify(plain({ M: item }), null, 2); } catch { return undefined; }
}

export function cellText(value: Attribute) {
  if ('N' in value) return value.N;
  if ('S' in value) return value.S;
  if ('B' in value) return value.B;
  try { return JSON.stringify(plain(value)); } catch { return JSON.stringify(value); }
}

export function itemKey(source: DataSource, item: Item): Item {
  const keys = source.sk ? [source.pk, source.sk] : [source.pk];
  return Object.fromEntries(keys.map(({ name, type }) => {
    const attr = item[name];
    if (!Object.hasOwn(item, name) || !Object.hasOwn(attr, type) || !Object.values(attr)[0]) {
      throw new Error(`Key ${name} must have a non-empty ${type} value.`);
    }
    return [name, attr];
  }));
}

export function writeRequest(table: string, source: DataSource, item: Item, original?: Item) {
  const key = itemKey(source, item);
  const names: Record<string, string> = { '#pk': source.pk.name };
  const common = { TableName: table, ExpressionAttributeNames: names };
  if (!original) return { operation: 'PutItem', input: { ...common, Item: item, ConditionExpression: 'attribute_not_exists(#pk)' } };
  if (JSON.stringify(itemKey(source, original)) !== JSON.stringify(key)) throw new Error('Primary key values cannot be changed.');

  // Patch only modified attributes; concurrent edits to other fields must survive.
  const conditions = ['attribute_exists(#pk)'];
  const set: string[] = [];
  const remove: string[] = [];
  const values: Item = {};
  for (const name of new Set([...Object.keys(original), ...Object.keys(item)])) {
    const old = Object.hasOwn(original, name) ? original[name] : undefined;
    const next = Object.hasOwn(item, name) ? item[name] : undefined;
    if (JSON.stringify(old) === JSON.stringify(next)) continue;
    const i = conditions.length - 1;
    const alias = '#a' + i;
    names[alias] = name;
    if (old) values[':old' + i] = old;
    conditions.push(old ? alias + ' = :old' + i : 'attribute_not_exists(' + alias + ')');
    if (next) {
      values[':v' + i] = next;
      set.push(alias + ' = :v' + i);
    } else remove.push(alias);
  }
  if (!set.length && !remove.length) throw new Error('No changes to save.');
  const update = [set.length && 'SET ' + set.join(', '), remove.length && 'REMOVE ' + remove.join(', ')].filter(Boolean).join(' ');
  return { operation: 'UpdateItem', input: { ...common, Key: key, UpdateExpression: update,
    ConditionExpression: conditions.join(' AND '), ExpressionAttributeValues: values } };
}
