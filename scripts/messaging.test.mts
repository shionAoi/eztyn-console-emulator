import assert from 'node:assert/strict';
import test from 'node:test';
import {
  channelInput, deleteMessageInput, listQueues, listSubscriptions, listTopics, mergeMessages,
  messageInput, queueChanges, subscribeInput, unsubscribeInput,
} from '../client/src/messaging.ts';

const arn = 'arn:aws:sns:us-east-1:012345678901:Orders';
const queue = 'arn:aws:sqs:us-east-1:012345678901:Incoming';
const url = 'https://localhost:9297/012345678901/Incoming';

test('standard queue and topic creation, send and publish keep their existing inputs', () => {
  assert.deepEqual(channelInput('sqs', { name: 'Incoming' }), { QueueName: 'Incoming' });
  assert.deepEqual(channelInput('sns', { name: 'Orders' }), { Name: 'Orders' });
  assert.deepEqual(messageInput('sqs', url, { body: 'test', delay: '0' }), { QueueUrl: url, MessageBody: 'test', DelaySeconds: 0 });
  assert.deepEqual(messageInput('sns', arn, { message: 'hello', subject: 'Order' }), { TopicArn: arn, Message: 'hello', Subject: 'Order' });
  assert.throws(() => messageInput('sqs', url, { body: 'test', delay: '901' }), /900/);
});

test('FIFO creation supports suffix inference or explicit selection with configurable deduplication', () => {
  assert.deepEqual(channelInput('sqs', { name: 'Incoming.fifo' }), {
    QueueName: 'Incoming.fifo', Attributes: { FifoQueue: 'true', ContentBasedDeduplication: 'true' },
  });
  assert.deepEqual(channelInput('sns', { name: 'Orders', type: 'FIFO', dedup: 'Disabled' }), {
    Name: 'Orders.fifo', Attributes: { FifoTopic: 'true', ContentBasedDeduplication: 'false' },
  });
});

test('FIFO messages carry group and deduplication IDs, never per-message queue delay', () => {
  const values = { group: 'account', dedup: 'order-456', message: 'hello', body: 'test', delay: '120' };
  const ids = { MessageGroupId: 'account', MessageDeduplicationId: 'order-456' };
  assert.deepEqual(messageInput('sqs', url + '.fifo', values), { QueueUrl: url + '.fifo', MessageBody: 'test', ...ids });
  assert.deepEqual(messageInput('sns', arn + '.fifo', values), { TopicArn: arn + '.fifo', Message: 'hello', ...ids });
  assert.throws(() => messageInput('sns', arn + '.fifo', { message: 'test', group: 'a' }, false), /deduplication/i);
  assert.throws(() => messageInput('sqs', url + '.fifo', { body: 'test' }), /group/i);
});

test('queue edits whitelist only changed, bounded settings and retain string values', () => {
  const original = { VisibilityTimeout: '30', DelaySeconds: '15' };
  assert.deepEqual(queueChanges(original, { VisibilityTimeout: '30', DelaySeconds: '0', Policy: 'ignored' }), { DelaySeconds: '0' });
  for (const fields of [{ VisibilityTimeout: '43201' }, { DelaySeconds: '-1' }, { ReceiveMessageWaitTimeSeconds: '0.5' }, { MessageRetentionPeriod: '59' }]) {
    assert.throws(() => queueChanges(original, fields), /seconds/);
  }
  assert.throws(() => queueChanges(original, original), /changes/);
});

test('only the most recent receipt handle is used to delete a selected message', () => {
  const old = { MessageId: 'm1', ReceiptHandle: 'old' };
  const fresh = { ...old, ReceiptHandle: 'new' };
  const other = { MessageId: 'm2', ReceiptHandle: 'other' };
  const rows = mergeMessages([old, other], [fresh]);
  assert.deepEqual(rows, [fresh, other]);
  assert.deepEqual(deleteMessageInput(url, rows[0]), { QueueUrl: url, ReceiptHandle: 'new' });
  assert.throws(() => deleteMessageInput(url, { ...fresh, ReceiptHandle: '' }), /receipt/i);
});

test('subscribe validates local ARN destinations; unsubscribe accepts only a subscription on the active topic', () => {
  const sub = arn + ':sub-1';
  assert.deepEqual(subscribeInput(arn, { protocol: 'sqs', endpoint: queue, raw: 'Enabled' }),
    { TopicArn: arn, Protocol: 'sqs', Endpoint: queue, Attributes: { RawMessageDelivery: 'true' } });
  assert.deepEqual(unsubscribeInput(arn, sub), { SubscriptionArn: sub });
  assert.throws(() => unsubscribeInput(arn, 'PendingConfirmation'), /subscription/i);
  assert.throws(() => unsubscribeInput(arn, arn + 'Other:sub-1'), /subscription/i);
  assert.throws(() => subscribeInput(arn, { protocol: 'sqs', endpoint: url }), /ARN/);
  const fn = 'arn:aws:lambda:us-east-1:012345678901:function:ProcessOrders';
  assert.equal(subscribeInput(arn, { protocol: 'lambda', endpoint: fn }).Endpoint, fn);
  assert.throws(() => subscribeInput(arn + '.fifo', { protocol: 'lambda', endpoint: fn }), /SQS/);
});

test('all messaging lists collect every page and preserve the topic or SQS result limit', async () => {
  const subscription = { Protocol: 'sqs', Endpoint: queue, SubscriptionArn: arn + ':sub-1' };
  const input = (field: string, item: unknown, base: object) => async (params: Record<string, unknown>) => {
    assert.deepEqual(params, params.NextToken ? { ...base, NextToken: 'next' } : base);
    return params.NextToken ? { [field]: [item] } : { NextToken: 'next' };
  };
  assert.deepEqual(await listQueues(input('QueueUrls', url, { MaxResults: 1000 })), [url]);
  assert.deepEqual(await listTopics(input('Topics', { TopicArn: arn }, {})), [{ TopicArn: arn }]);
  assert.deepEqual(await listSubscriptions(arn, input('Subscriptions', subscription, { TopicArn: arn })), [subscription]);
});
