import assert from 'node:assert/strict';
import test from 'node:test';
import { collectPages } from '../client/src/pagination.ts';
import { inventorySources, loadSource, toggleFavorite } from '../client/src/inventory.ts';
import { CATALOG } from '../client/src/catalog.ts';

test('pages preserve filters and stop on the last page, including lower-case tokens and marker dialects', async () => {
  for (const [response, field] of [
    [{ NextToken: 'b' }, 'NextToken'], [{ nextToken: 'b' }, 'nextToken'],
    [{ LastEvaluatedTableName: 'b' }, 'ExclusiveStartTableName'], [{ NextMarker: 'b' }, 'Marker'],
    [{ IsTruncated: true, Marker: 'b' }, 'Marker'], [{ ContinuationToken: 'b' }, 'ContinuationToken'],
    [{ position: 'b' }, 'position'],
  ] as const) {
    const requests: object[] = [];
    const rows = await collectPages(async input => {
      requests.push(input);
      return requests.length === 1 ? { ...response, items: [1] } : { items: [2], IsTruncated: false, Marker: 'b' };
    }, { Filter: 'a' }, page => page.items);
    assert.deepEqual(rows, [1,2]);
    assert.deepEqual(requests, [{ Filter: 'a' }, { Filter: 'a', [field]: 'b' }]);
  }
});
test('repeated tokens never loop or masquerade as a complete count', async () => {
  await assert.rejects(collectPages(async () => ({ NextToken: 'same' }), {}, () => []), /repeated/i);
});
test('every catalog service has searchable sources and resource links preserve IDs', async () => {
  for (const s of CATALOG) assert.ok(inventorySources.some(src => src.service.id === s.id), s.id);
  const source = (op:string) => inventorySources.find(src => src.operation === op)!;
  const [instance] = await loadSource(source('DescribeInstances'), async () => ({ Reservations: [{ Instances: [{ InstanceId: 'i-1' }] }] }));
  assert.equal(instance.href, '/ec2/instances/i-1');
  const [topic] = await loadSource(source('ListTopics'), async () => ({ Topics: [{ TopicArn: 'arn:x/y' }] }));
  assert.equal(topic.href, '/sns/topics/arn%3Ax%2Fy');
  const [table] = await loadSource(source('ListTables'), async () => ({ TableNames: ['test'] }));
  assert.equal(table.href, '/dynamodb/tables/test');
});
test('favorites preserve selection order and toggle without duplicates', () => {
  assert.deepEqual(toggleFavorite(['s3'], 'lambda'), ['s3','lambda']);
  assert.deepEqual(toggleFavorite(['s3','lambda'], 's3'), ['lambda']);
});

test('CloudWatch pages advance backward for a stream and forward for a filter, stopping on a repeated token', async () => {
  const { logCursor } = await import('../client/src/pagination.ts');
  const response = { nextBackwardToken: 'older', nextToken: 'more' };
  assert.equal(logCursor(response, true, []), 'older');
  assert.equal(logCursor(response, false, []), 'more');
  assert.equal(logCursor(response, true, ['older']), undefined);
  assert.equal(logCursor({}, false, []), undefined);
});
