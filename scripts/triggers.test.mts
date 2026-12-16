import assert from 'node:assert/strict';
import test from 'node:test';
import { addTrigger, arnName, arnService, listDestinations, policyTriggers, removeTrigger, setDestination } from '../client/src/lambdaTriggers.ts';

const fn = 'arn:aws:lambda:us-east-1:000000000000:function:f';
const notFound = Object.assign(new Error('missing'), { name: 'ResourceNotFoundException' });

/** Replies from `replies` by operation (an Error is thrown) and records every request. */
function fake(replies: Record<string, unknown> = {}) {
  const calls: [string, any][] = [];
  const send = async (_service: string, operation: string, input?: object) => {
    calls.push([operation, input]);
    if (replies[operation] instanceof Error) throw replies[operation];
    return replies[operation] ?? {};
  };
  return { send, calls };
}

test('ARNs give the catalog service and a readable name', () => {
  assert.equal(arnService('arn:aws:events:us-east-1:0:rule/r'), 'eventbridge');
  assert.equal(arnName('arn:aws:events:us-east-1:0:rule/bus/r'), 'bus/r');
  assert.equal(arnName('arn:aws:dynamodb:us-east-1:0:table/orders/stream/2026-12-16T00:00:00.000'), 'orders');
  assert.equal(arnName('arn:aws:s3:::my-bucket'), 'my-bucket');
  assert.equal(arnName(fn), 'f');
});

test('the resource policy yields push triggers and ignores other statements', () => {
  const allow = { Effect: 'Allow', Action: 'lambda:InvokeFunction' };
  const policy = JSON.stringify({ Statement: [
    { ...allow, Sid: 'a', Principal: { Service: 'sns.amazonaws.com' }, Condition: { ArnLike: { 'AWS:SourceArn': 'arn:aws:sns:us-east-1:0:top' } } },
    { ...allow, Sid: 'b', Principal: { Service: 'events.amazonaws.com' } },
    { ...allow, Sid: 'c', Principal: { AWS: '123456789012' } },
    { ...allow, Sid: 'd', Principal: '*' },
    { Effect: 'Deny', Sid: 'e', Principal: { Service: 's3.amazonaws.com' } },
  ] });
  assert.deepEqual(policyTriggers(policy).map(t => [t.id, t.service, t.source]),
    [['a', 'sns', 'arn:aws:sns:us-east-1:0:top'], ['b', 'eventbridge', 'events.amazonaws.com']]);
  assert.deepEqual(policyTriggers(undefined), []);
});

test('S3 triggers keep every other bucket notification when added and removed', async () => {
  const other = { Id: 'x', LambdaFunctionArn: fn + '2' };
  const mine = { Id: 'mine', LambdaFunctionArn: fn };
  const existing = { $metadata: {}, QueueConfigurations: [{ Id: 'q' }], LambdaFunctionConfigurations: [other, mine] };
  const add = fake({ GetBucketNotificationConfiguration: existing });
  await addTrigger(add.send, 'f', fn, 'arn:aws:s3:::b', 'id');
  const added = add.calls.at(-1)![1].NotificationConfiguration;
  assert.deepEqual(added.QueueConfigurations, [{ Id: 'q' }]);
  assert.deepEqual(added.LambdaFunctionConfigurations.map((c: any) => c.Id), ['x', 'mine', 'id']);
  assert.equal('$metadata' in added, false);
  const remove = fake({ GetBucketNotificationConfiguration: existing });
  await removeTrigger(remove.send, 'f', fn, { id: 'id', service: 's3', source: 'arn:aws:s3:::b', mapping: false });
  assert.deepEqual(remove.calls.find(([o]) => o.startsWith('Put'))![1].NotificationConfiguration, { QueueConfigurations: [{ Id: 'q' }], LambdaFunctionConfigurations: [other] });
  assert.equal(remove.calls.at(-1)![0], 'RemovePermission');
});

test('a failed subscription or target does not leave its permission behind', async () => {
  const sns = fake({ Subscribe: new Error('no') });
  await assert.rejects(addTrigger(sns.send, 'f', fn, 'arn:aws:sns:us-east-1:0:top', 'id'), /no/);
  assert.deepEqual(sns.calls.at(-1), ['RemovePermission', { FunctionName: 'f', StatementId: 'id' }]);
  const rule = fake({ PutTargets: { FailedEntryCount: 1, FailedEntries: [{ ErrorMessage: 'limit' }] } });
  await assert.rejects(addTrigger(rule.send, 'f', fn, 'arn:aws:events:us-east-1:0:rule/r', 'id'), /limit/);
  assert.equal(rule.calls.at(-1)![0], 'RemovePermission');
});

test('removing a trigger disconnects only this function, even when the source is gone', async () => {
  const sns = fake({ ListSubscriptionsByTopic: { Subscriptions: [{ Endpoint: fn, SubscriptionArn: 's1' }, { Endpoint: fn + '2', SubscriptionArn: 's2' }] } });
  const trigger = { id: 'id', service: 'sns', source: 'arn:aws:sns:us-east-1:0:top', mapping: false };
  await removeTrigger(sns.send, 'f', fn, trigger);
  assert.deepEqual(sns.calls.filter(([o]) => o === 'Unsubscribe'), [['Unsubscribe', { SubscriptionArn: 's1' }]]);
  const gone = fake({ ListSubscriptionsByTopic: Object.assign(new Error(), { name: 'NotFoundException' }) });
  await removeTrigger(gone.send, 'f', fn, trigger);
  assert.equal(gone.calls.at(-1)![0], 'RemovePermission');
});

test('destinations are created, then changed one at a time', async () => {
  const none = fake({ GetFunctionEventInvokeConfig: notFound });
  assert.deepEqual(await listDestinations(none.send, 'f'), []);
  await setDestination(none.send, 'f', 'OnSuccess', 'arn:aws:sqs:us-east-1:0:q');
  assert.equal(none.calls.at(-1)![0], 'PutFunctionEventInvokeConfig');
  const both = fake({ GetFunctionEventInvokeConfig: { DestinationConfig: { OnSuccess: { Destination: 'a' }, OnFailure: { Destination: 'b' } } } });
  await setDestination(both.send, 'f', 'OnFailure');
  assert.deepEqual(both.calls.at(-1), ['UpdateFunctionEventInvokeConfig', { FunctionName: 'f', DestinationConfig: { OnSuccess: { Destination: 'a' }, OnFailure: {} } }]);
});
