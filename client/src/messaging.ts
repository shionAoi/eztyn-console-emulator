import { collectPages } from './pagination';

type Values = Record<string, string>;
type Page = Record<string, unknown>;
type Request = (input: Page) => Promise<Page>;

export interface Subscription { SubscriptionArn: string; Protocol: string; Endpoint: string; Owner?: string }

export const listQueues = (send: Request) =>
  collectPages(send, { MaxResults: 1000 }, page => (page.QueueUrls ?? []) as string[]);
export const listTopics = (send: Request) =>
  collectPages(send, {}, page => (page.Topics ?? []) as { TopicArn: string }[]);
export const listSubscriptions = (arn: string, send: Request) =>
  collectPages(send, { TopicArn: arn }, page => (page.Subscriptions ?? []) as Subscription[]);

export const channelFields = [
  { key: 'name', label: 'Name', description: 'A name ending in .fifo selects FIFO automatically.' },
  { key: 'type', label: 'Type', options: ['Automatic', 'FIFO'], description: 'Automatic creates a standard resource unless the name ends in .fifo. FIFO adds the suffix if needed.' },
  { key: 'dedup', label: 'Content-based deduplication', options: ['Enabled', 'Disabled'], description: 'Applies only to FIFO. If disabled, each message needs a deduplication ID.' },
];

export function channelInput(service: 'sqs' | 'sns', values: Values) {
  const name = values.name.trim();
  const fifo = values.type === 'FIFO' || name.endsWith('.fifo');
  const fullName = fifo && !name.endsWith('.fifo') ? name + '.fifo' : name;
  const resource = service === 'sqs' ? { QueueName: fullName } : { Name: fullName };
  const typeKey = service === 'sqs' ? 'FifoQueue' : 'FifoTopic';
  const attributes = { [typeKey]: 'true', ContentBasedDeduplication: String(values.dedup !== 'Disabled') };
  return { ...resource, ...(fifo ? { Attributes: attributes } : {}) };
}

export const fifoFields = (contentBased: boolean) => [
  { key: 'group', label: 'Message group ID', initial: 'default' },
  { key: 'dedup', label: 'Message deduplication ID', optional: contentBased,
    description: contentBased ? 'Leave empty to use the message body hash.' : 'Required when content-based deduplication is disabled.' },
];

export const queueSettings = [
  { key: 'VisibilityTimeout', label: 'Visibility timeout', min: 0, max: 43200 },
  { key: 'DelaySeconds', label: 'Delivery delay', min: 0, max: 900 },
  { key: 'ReceiveMessageWaitTimeSeconds', label: 'Receive message wait time', min: 0, max: 20 },
  { key: 'MessageRetentionPeriod', label: 'Message retention period', min: 60, max: 1209600 },
];

function seconds(value: string, label: string, min: number, max: number) {
  if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max) {
    throw new Error(`${label} must be a whole number from ${min} to ${max} seconds.`);
  }
  return Number(value);
}

export function queueChanges(original: Values, values: Values) {
  const changes: Values = {};
  for (const { key, label, min, max } of queueSettings) {
    if (values[key] === undefined || values[key] === original[key] || (!values[key] && !original[key])) continue;
    changes[key] = String(seconds(values[key], label, min, max));
  }
  if (!Object.keys(changes).length) throw new Error('No changes to save.');
  return changes;
}

export function messageInput(service: 'sqs' | 'sns', target: string, values: Values, contentBased = true, fifo = target.endsWith('.fifo')) {
  const message = service === 'sqs' ? { QueueUrl: target, MessageBody: values.body } :
    { TopicArn: target, Message: values.message, ...(values.subject ? { Subject: values.subject } : {}) };
  if (!fifo) return service === 'sqs'
    ? { ...message, DelaySeconds: seconds(values.delay ?? '0', 'Delay', 0, 900) } : message;
  if (!values.group?.trim()) throw new Error('Enter a message group ID.');
  if (!contentBased && !values.dedup?.trim()) throw new Error('Enter a message deduplication ID.');
  return { ...message, MessageGroupId: values.group, ...(values.dedup ? { MessageDeduplicationId: values.dedup } : {}) };
}

export function mergeMessages<T extends { MessageId: string }>(existing: T[], received: T[]) {
  const fresh = new Map(received.map(message => [message.MessageId, message]));
  return [...fresh.values(), ...existing.filter(message => !fresh.has(message.MessageId))];
}

export function deleteMessageInput(url: string, message: { ReceiptHandle: string }) {
  if (!message.ReceiptHandle) throw new Error('No receipt handle. Poll for messages again.');
  return { QueueUrl: url, ReceiptHandle: message.ReceiptHandle };
}

export function subscribeInput(arn: string, values: Values) {
  const protocol = values.protocol;
  const endpoint = values.endpoint.trim();
  if (arn.endsWith('.fifo') && protocol !== 'sqs') throw new Error('FIFO topics support only SQS subscriptions here.');
  const pattern = protocol === 'sqs' ? /^arn:[^:]+:sqs:[^:]+:[^:]+:[\w.-]+$/ : /^arn:[^:]+:lambda:[^:]+:[^:]+:function:[\w-]+(?::[\w$-]+)?$/;
  if (!['sqs', 'lambda'].includes(protocol) || !pattern.test(endpoint)) throw new Error('Enter an emulator ARN matching the selected protocol.');
  const attributes: Values = {};
  if (values.raw === 'Enabled') {
    if (protocol !== 'sqs') throw new Error('Raw message delivery is only available for SQS subscriptions here.');
    attributes.RawMessageDelivery = 'true';
  }
  if (values.filter?.trim()) {
    const policy = JSON.parse(values.filter);
    if (!policy || typeof policy !== 'object' || Array.isArray(policy)) throw new Error('The filter policy must be a JSON object.');
    attributes.FilterPolicy = JSON.stringify(policy);
  }
  return { TopicArn: arn, Protocol: protocol, Endpoint: endpoint, ...(Object.keys(attributes).length ? { Attributes: attributes } : {}) };
}

export function unsubscribeInput(arn: string, subscription: string) {
  if (!subscription?.startsWith(arn + ':') || !subscription.slice(arn.length + 1)) throw new Error('Select a confirmed subscription on this topic.');
  return { SubscriptionArn: subscription };
}
