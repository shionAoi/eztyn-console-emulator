import assert from 'node:assert/strict';
import test from 'node:test';
import {
  itemKey, parseItem, plainJson, readRequest, readPage, writeRequest,
  type Item, type DataSource,
} from '../client/src/dynamoItems.ts';

const table: DataSource = { pk: { name: 'id', type: 'S' }, sk: { name: 'seq', type: 'N' } };
const key = { id: { S: 'abc' }, seq: { N: '1' } };
const big = '9007199254740993123456789';

test('plain scan and partition query retain the existing limit and exact equality filter', () => {
  assert.deepEqual(readRequest('Orders', table, {}), { operation: 'Scan', input: { TableName: 'Orders', Limit: 200 } });
  assert.deepEqual(readRequest('Orders', table, { partition: 'abc', filters: [{ name: 'paid', type: 'BOOL', op: '=', value: 'false' }] }), {
    operation: 'Query', input: {
      TableName: 'Orders', Limit: 200, KeyConditionExpression: '#pk = :pk', FilterExpression: '#f0 = :f0',
      ExpressionAttributeNames: { '#pk': 'id', '#f0': 'paid' },
      ExpressionAttributeValues: { ':pk': { S: 'abc' }, ':f0': { BOOL: false } },
    },
  });
});

test('secondary index uses its own key types, sort bounds, descending order and aliased filters', () => {
  const source: DataSource = { index: 'ByRank', pk: { name: 'type', type: 'N' }, sk: { name: 'rank', type: 'S' } };
  const result = readRequest('Orders', source, {
    partition: big, sort: { op: 'BETWEEN', value: 'A', end: 'C' }, descending: true,
    filters: [{ name: 'date.created', op: '>=', type: 'N', value: '0' }, { name: 'new', op: 'attribute_exists', type: 'S', value: '' }],
  });
  assert.deepEqual(result.input, {
    TableName: 'Orders', Limit: 200, IndexName: 'ByRank', ScanIndexForward: false,
    KeyConditionExpression: '#pk = :pk AND #sk BETWEEN :sk AND :end',
    FilterExpression: '#f0 >= :f0 AND attribute_exists(#f1)',
    ExpressionAttributeNames: { '#pk': 'type', '#sk': 'rank', '#f0': 'date.created', '#f1': 'new' },
    ExpressionAttributeValues: { ':pk': { N: big }, ':sk': { S: 'A' }, ':end': { S: 'C' }, ':f0': { N: '0' } },
  });
  assert.equal(readRequest('Orders', source, { partition: '1', sort: { op: 'begins_with', value: 'x' } }).input.KeyConditionExpression, '#pk = :pk AND begins_with(#sk, :sk)');
  assert.throws(() => readRequest('Orders', table, { partition: 'x', filters: [{ name: 'id', type: 'S', op: '=', value: 'x' }] }), /key/i);
  assert.throws(() => readRequest('Orders', table, { partition: 'x', sort: { op: 'begins_with', value: '1' } }), /number/i);
});

test('paging preserves the applied request and follows empty filtered pages until an empty key', async () => {
  for (const criteria of [{}, { partition: 'abc' }]) {
    const request = readRequest('Orders', table, criteria);
    const first = await readPage(request, undefined, async () => ({ Items: [], LastEvaluatedKey: key, ScannedCount: 200 }));
    assert.deepEqual(first, { items: [], cursor: key, evaluated: 200 });
    const second = await readPage(request, first.cursor, async (operation, input) => {
      assert.equal(operation, request.operation);
      assert.deepEqual(input, { ...request.input, ExclusiveStartKey: key });
      return { Items: [key], ScannedCount: 1, LastEvaluatedKey: {} };
    });
    assert.deepEqual(second, { items: [key], evaluated: 1, cursor: undefined });
    assert.ok(!('ExclusiveStartKey' in request.input));
    await assert.rejects(readPage(request, key, async () => ({ LastEvaluatedKey: key })), /repeated/i);
  }
});

test('DynamoDB JSON preserves nested sets, binary data and large numbers', () => {
  const item: Item = { ...key, data: { M: { fields: { L: [
    { SS: ['one', 'two'] }, { NS: [big, '0'] }, { BS: ['/w=='] }, { N: big }, { B: 'AA==' },
  ] } } } };
  assert.deepEqual(parseItem(JSON.stringify(item), true), item);
  assert.equal(plainJson(item), undefined);
  assert.equal(plainJson({ n: { N: '0.123456789123456789' } }), undefined);
  for (const text of ['[]', '{"id":{"N":1}}', '{"id":{"NS":[]}}', '{"id":{"S":"id","N":"1"}}', '{"a":{"M":{"b":{"B":"not base64"}}}}']) {
    assert.throws(() => parseItem(text, true));
  }
});

test('plain JSON retains nested documents and the original key values', () => {
  const item = parseItem('{"id":"abc","seq":1,"values":[true,null,{"n":1.25}]}', false);
  assert.deepEqual(item, { ...key, values: { L: [{ BOOL: true }, { NULL: true }, { M: { n: { N: '1.25' } } }] } });
  assert.deepEqual(parseItem(plainJson(item)!, false), item);
  assert.deepEqual(itemKey(table, item), key);
  assert.deepEqual(parseItem('{"n":' + big + '}', false), { n: { N: big } });
});

test('create requires both valid keys and cannot overwrite an existing item', () => {
  for (const bad of [{ id: { S: 'abc' } }, { ...key, id: { S: '' } }, { ...key, seq: { S: '1' } }]) {
    assert.throws(() => writeRequest('Orders', table, bad), /key/i);
  }
  assert.deepEqual(writeRequest('Orders', table, key), {
    operation: 'PutItem', input: { TableName: 'Orders', Item: key, ConditionExpression: 'attribute_not_exists(#pk)', ExpressionAttributeNames: { '#pk': 'id' } },
  });
});

test('updates keep keys immutable and only patch changed fields with optimistic conditions', () => {
  const original = { ...key, tags: { SS: ['old'] }, count: { N: big }, obsolete: { BOOL: false } };
  assert.throws(() => writeRequest('Orders', table, { ...key, seq: { N: '2' } }, original), /key/i);
  const changed = { ...key, tags: { SS: ['new'] }, count: { N: big }, new: { S: 'value' } };
  assert.deepEqual(writeRequest('Orders', table, changed, original), {
    operation: 'UpdateItem', input: {
      TableName: 'Orders', Key: key,
      UpdateExpression: 'SET #a0 = :v0, #a2 = :v2 REMOVE #a1',
      ConditionExpression: 'attribute_exists(#pk) AND #a0 = :old0 AND #a1 = :old1 AND attribute_not_exists(#a2)',
      ExpressionAttributeNames: { '#pk': 'id', '#a0': 'tags', '#a1': 'obsolete', '#a2': 'new' },
      ExpressionAttributeValues: { ':old0': original.tags, ':v0': changed.tags, ':old1': original.obsolete, ':v2': changed.new },
    },
  });
});
