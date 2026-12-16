import assert from 'node:assert/strict';
import test from 'node:test';
import * as sdk from '../server/src/emulator.ts';
import { editField, parseRequest } from '../client/src/requestFields.ts';

test('operation discovery keeps real commands sorted and excludes the Smithy base command', async () => {
  const names = await sdk.operations('sqs');
  assert.ok(names.includes('SendMessage'));
  assert.deepEqual(names, [...names].sort());
  assert.equal(names.includes('$'), false);
  await assert.rejects(sdk.operations('../sqs'), sdk.BadRequest);
});

test('operation metadata describes real SDK fields without contacting an endpoint', async () => {
  const { fields } = await sdk.operationSchema('sqs', 'SendMessage');
  assert.deepEqual(fields.filter(f => f.required).map(f => f.name), ['QueueUrl', 'MessageBody']);
  assert.equal(fields.find(f => f.name === 'MessageBody')?.kind, 'string');
  assert.equal(fields.find(f => f.name === 'DelaySeconds')?.kind, 'number');
  assert.equal(fields.find(f => f.name === 'MessageAttributes')?.kind, 'object');
  const ec2 = await sdk.operationSchema('ec2', 'DescribeInstances');
  assert.equal(ec2.fields.find(f => f.name === 'DryRun')?.kind, 'boolean');
  assert.equal(ec2.fields.find(f => f.name === 'Filters')?.kind, 'array');
  assert.deepEqual((await sdk.operationSchema('sts', 'GetCallerIdentity')).fields, []);
});

test('enum fields list their predefined values, and free-text fields do not', async () => {
  const options = async (service: string, operation: string, name: string) =>
    (await sdk.requestFields(service, operation)).fields.find(f => f.name === name)?.options;
  assert.ok((await options('lambda', 'CreateFunction', 'Runtime'))?.includes('nodejs22.x'));
  assert.deepEqual((await options('lambda', 'CreateFunction', 'Architectures'))?.toSorted(), ['arm64', 'x86_64']);
  assert.ok((await options('ec2', 'RunInstances', 'InstanceType'))?.includes('t3.micro'));
  assert.deepEqual((await options('dynamodb', 'CreateTable', 'BillingMode'))?.toSorted(), ['PAY_PER_REQUEST', 'PROVISIONED']);
  assert.equal(await options('lambda', 'CreateFunction', 'Handler'), undefined);
  assert.equal(await options('lambda', 'CreateFunction', 'VpcConfig'), undefined);
  assert.deepEqual((await sdk.requestFields('sts', 'GetCallerIdentity')).fields, []);
  await assert.rejects(sdk.requestFields('../ec2', 'RunInstances'), sdk.BadRequest);
});

test('only operations from installed services have metadata', async () => {
  await assert.rejects(sdk.operationSchema('../ec2', 'RunInstances'), sdk.BadRequest);
  await assert.rejects(sdk.operationSchema('s3', '$'), sdk.BadRequest);
  await assert.rejects(sdk.operationSchema('s3', 'CreateBucketRequest'), sdk.BadRequest);
  await assert.rejects(sdk.call('sqs', '$', {}, 'us-east-1'), sdk.BadRequest);
});

test('guided edits preserve unknown fields, typed values, and intentional omissions', () => {
  const input = { Extra: { nested: 1 }, Name: 'original' };
  const edited = editField(input, 'Name', 'string', '123');
  assert.deepEqual(edited, { Extra: { nested: 1 }, Name: '123' });
  assert.equal(input.Name, 'original');
  assert.deepEqual(editField(edited, 'Name', 'string', ''), { Extra: { nested: 1 } });
  assert.deepEqual(editField({}, 'Count', 'number', '0'), { Count: 0 });
  assert.deepEqual(editField({}, 'Enabled', 'boolean', 'false'), { Enabled: false });
  assert.deepEqual(editField({}, 'Names', 'array', '["a"]'), { Names: ['a'] });
  assert.deepEqual(editField({}, 'Tags', 'object', '{"tag":"value"}'), { Tags: { tag: 'value' } });
});

test('an invalid request cannot silently replace a previous draft with a different payload', () => {
  assert.deepEqual(parseRequest(''), {});
  assert.deepEqual(parseRequest('{"x":1}'), { x: 1 });
  for (const value of ['[1]', 'null', '42', '{']) assert.throws(() => parseRequest(value));
  assert.throws(() => editField({}, 'Payload', 'object', '{'));
  assert.throws(() => editField({}, 'Attributes', 'object', '[]'));
  assert.throws(() => editField({}, 'Filters', 'array', '{}'));
  assert.throws(() => editField({}, 'Count', 'number', '1e999'));
});
