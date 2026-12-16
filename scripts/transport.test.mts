import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeAttributes, encodeAttributes } from '../server/src/attributes.ts';

test('DynamoDB binary attributes round trip through nested lists and maps without UTF-8 loss', () => {
  const request = { Item: { B: { S: 'ordinary' }, nested: { L: [{ B: '/wA=' }, { M: { bytes: { BS: ['AA==', 'gA=='] } } }] } } };
  const decoded = decodeAttributes(request);
  assert.deepEqual(decoded.Item.nested.L[0].B, Buffer.from([255, 0]));
  assert.deepEqual(decoded.Item.nested.L[1].M.bytes.BS[1], Buffer.from([128]));
  assert.deepEqual(encodeAttributes(decoded), request);
  assert.deepEqual(encodeAttributes({ LastEvaluatedKey: { key: { B: new Uint8Array([255]) } } }), { LastEvaluatedKey: { key: { B: '/w==' } } });
  assert.throws(() => decodeAttributes({ Item: { value: { B: 'nope!' } } }), /base64/);
});

test('DynamoDB plain text and sets are preserved', () => {
  const input = { TableName: 'example', Item: { B: { S: 'text' }, tags: { SS: ['one','two'] }, enabled: { BOOL: false } } };
  assert.deepEqual(encodeAttributes(decodeAttributes(input)), input);
});

test('Lambda deployment ZIPs decode for create and update without transforming invocation text or S3 locations', async () => {
  const { decodeLambda } = await import('../server/src/attributes.ts');
  const zip = { ZipFile: 'UEsDBA==' };
  assert.deepEqual(decodeLambda('CreateFunction', { FunctionName: 'sample', Code: zip }), {
    FunctionName: 'sample', Code: { ZipFile: Buffer.from('504b0304', 'hex') },
  });
  assert.deepEqual(decodeLambda('UpdateFunctionCode', zip), { ZipFile: Buffer.from('504b0304', 'hex') });
  assert.deepEqual(decodeLambda('CreateFunction', { Code: { S3Bucket: 'example' } }), { Code: { S3Bucket: 'example' } });
  assert.deepEqual(decodeLambda('Invoke', { Payload: 'test' }), { Payload: 'test' });
  assert.throws(() => decodeLambda('UpdateFunctionCode', { ZipFile: 'bad!' }), /base64/);
});

test('SDK blob and timestamp fields use wire-compatible values without reinterpreting ordinary strings', async () => {
  const { sdkInput } = await import('../server/src/attributes.ts');
  const { operationSchema } = await import('../server/src/emulator.ts');
  const input = { Name: 'console-parity', FunctionCode: 'function handler(event) { return event.request; }' };
  const cloudfront = await operationSchema('cloudfront', 'CreateFunction');
  assert.deepEqual(sdkInput(input, cloudfront.fields), { ...input, FunctionCode: Buffer.from(input.FunctionCode) });
  const start = '2026-01-01T00:00:00Z';
  const metrics = await operationSchema('cloudwatch', 'GetMetricStatistics');
  assert.deepEqual(sdkInput({ StartTime: start }, metrics.fields), { StartTime: new Date(start) });
  assert.throws(() => sdkInput({ StartTime: 'not-a-date' }, metrics.fields), /StartTime/);
  assert.deepEqual(sdkInput({ ZipFile: Buffer.from('zip') }, [{ name: 'ZipFile', kind: 'blob' }]), { ZipFile: Buffer.from('zip') });
});

test('rejects misspelled S3 version selectors before deletion', async () => {
  const { sdkInput } = await import('../server/src/attributes.ts');
  const { operationSchema } = await import('../server/src/emulator.ts');
  const { fields } = await operationSchema('s3', 'DeleteObject');
  const target = { Bucket: 'demo', Key: 'file' };
  assert.throws(() => sdkInput({ ...target, versionId: 'old' }, fields), { statusCode: 400, message: /versionId/ });
  const valid = { ...target, VersionId: 'old' };
  assert.deepEqual(sdkInput(valid, fields), valid);
});
