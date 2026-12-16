import assert from 'node:assert/strict';
import test from 'node:test';
import { operationLimit, optionLimits } from '../client/src/limits.ts';
import limits from '../client/src/limits.json' with { type: 'json' };
import * as sdk from '../server/src/emulator.ts';

test('recorded limits mark what fails and leave what works alone', () => {
  const runtimes = optionLimits('lambda', 'CreateFunction', 'Runtime');
  assert.match(runtimes['provided.al2023'], /Python and node/);
  assert.equal(runtimes['nodejs22.x'], undefined);
  assert.ok(operationLimit('ec2', 'CreateImage'));
  assert.equal(operationLimit('ec2', 'CreateVpcEndpoint'), undefined);
  assert.ok(optionLimits('ec2', 'CreateVpcEndpoint', 'VpcEndpointType').Tunnel);
  assert.deepEqual(optionLimits('s3', 'Unknown', 'Field'), {});
});

test('every recorded limit names a real operation and one of its options', async () => {
  for (const [service, operations] of Object.entries(limits.operations)) {
    const known = await sdk.operations(service);
    assert.deepEqual(operations.filter(o => !known.includes(o)), [], service);
  }
  for (const [key, values] of Object.entries(limits.options)) {
    const [service, operation, name] = key.split('/');
    const options = (await sdk.requestFields(service, operation)).fields.find(f => f.name === name)?.options;
    assert.deepEqual(Object.keys(values).filter(v => !options?.includes(v)), [], key);
  }
});
