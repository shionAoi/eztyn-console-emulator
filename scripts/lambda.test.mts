import assert from 'node:assert/strict';
import test from 'node:test';
import {
  configurationInput, deployInput, environmentInput, isUpdating, invokeInput, publishInput, versionInput,
} from '../client/src/lambdaFunctions.ts';

const fields = { FunctionName: 'hello', Role: 'arn:aws:iam::123456789012:role/test', Handler: 'index.handler', Runtime: 'nodejs22.x' };
const target = { ...fields, RevisionId: 'r1', CodeSha256: 'checksum', Timeout: 3, MemorySize: 128 };
const source = { type: 's3' as const, bucket: 'artifacts', key: 'packages/hello +.zip', version: 'v1+=' };
const location = { S3Bucket: 'artifacts', S3Key: 'packages/hello +.zip', S3ObjectVersion: 'v1+=' };

test('CreateFunction nests a binary-safe, standard base64 package; UpdateFunctionCode sends it at the top level', async () => {
  const bytes = Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.alloc(100000, 255), Buffer.from([0, 128, 81])]);
  const zip = { type: 'zip' as const, file: new File([bytes], 'code.zip') };
  const code = { ZipFile: bytes.toString('base64') };
  assert.deepEqual(await deployInput(fields, zip), { ...fields, Code: code });
  assert.deepEqual(await deployInput({}, zip, target), { FunctionName: 'hello', RevisionId: 'r1', ...code });
});

test('S3 packages retain exact object keys and optional versions for creation and code updates', async () => {
  assert.deepEqual(await deployInput(fields, source), { ...fields, Code: location });
  assert.deepEqual(await deployInput({}, source, target), { FunctionName: 'hello', RevisionId: 'r1', ...location });
  assert.deepEqual(await deployInput({}, { ...source, version: '' }, { FunctionName: 'hello' }),
    { FunctionName: 'hello', S3Bucket: 'artifacts', S3Key: source.key });
});

test('rejects incomplete or invalid deployment packages before calling the BFF', async () => {
  await assert.rejects(deployInput(fields, { type: 'zip' }), /zip/i);
  await assert.rejects(deployInput(fields, { type: 'zip', file: new File(['plain text'], 'file.zip') }), /zip/i);
  await assert.rejects(deployInput(fields, { ...source, key: '' }), /key/i);
  await assert.rejects(deployInput({ ...fields, Role: ' ' }, source), /role/i);
});

test('configuration updates preserve revision and exclude unchanged fields, including environment variables', () => {
  const values = { ...fields, MemorySize: '512', Timeout: '3', Description: '', Role: 'new-role' };
  assert.deepEqual(configurationInput({ ...target, Description: 'old' }, values),
    { FunctionName: 'hello', RevisionId: 'r1', MemorySize: 512, Role: 'new-role', Description: '' });
  for (const value of ['-1', '1.5', '', '3s']) assert.throws(() => configurationInput(target, { ...values, Timeout: value }), /Timeout/);
});

test('environment edits replace only the string map and cannot overwrite an unreadable environment', () => {
  assert.deepEqual(environmentInput(target, '{"MSG":"Hi","EMPTY":""}'),
    { FunctionName: 'hello', RevisionId: 'r1', Environment: { Variables: { MSG: 'Hi', EMPTY: '' } } });
  assert.deepEqual(environmentInput(target, '{}').Environment, { Variables: {} });
  for (const text of ['null', '[]', '{"KEY":1}', '{"KEY":null}']) assert.throws(() => environmentInput(target, text), /string/);
  assert.throws(() => environmentInput({ ...target, Environment: { Error: {} } }, '{}'), /unavailable/);
});

test('publish guards the reviewed revision and code hash; deleting a version requires a numeric qualifier', () => {
  assert.deepEqual(publishInput(target, 'release'), { FunctionName: 'hello', RevisionId: 'r1', CodeSha256: 'checksum', Description: 'release' });
  assert.deepEqual(versionInput('hello', '2'), { FunctionName: 'hello', Qualifier: '2' });
  for (const version of [undefined, '', '$LATEST', 'alias', '0']) assert.throws(() => versionInput('hello', version), /version/);
});

test('test events retain the original JSON payload and request log tail, optionally for a published version', () => {
  const event = '{ "example": true }';
  const expected = { FunctionName: 'hello', Payload: event, LogType: 'Tail' };
  assert.deepEqual(invokeInput('hello', event), expected);
  assert.deepEqual(invokeInput('hello', event, '3'), { ...expected, Qualifier: '3' });
  assert.throws(() => invokeInput('hello', '{'), /JSON/);
});

test('blocks conflicting Lambda edits only while creation or the previous update is pending', () => {
  assert.equal(isUpdating({ ...target, State: 'Pending' }), true);
  assert.equal(isUpdating({ ...target, State: 'Active', LastUpdateStatus: 'InProgress' }), true);
  assert.equal(isUpdating({ ...target, State: 'Active', LastUpdateStatus: 'Failed' }), false);
  assert.equal(isUpdating(target), false);
});
