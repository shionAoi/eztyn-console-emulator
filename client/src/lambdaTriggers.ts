type Request = (service: string, operation: string, input?: object) => Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** `service` is a catalog id, so it also selects the icon. */
export interface Trigger { id: string; service: string; source: string; state?: string; batchSize?: number; mapping: boolean }
/** Creating, Enabling, Updating, Deleting…: Lambda is still applying the last change. */
export const changing = (t: Trigger) => /ing$/.test(t.state ?? '');

export interface Destination { condition: Condition; service: string; arn: string }
export type Condition = 'OnSuccess' | 'OnFailure';
type DestinationConfig = Partial<Record<Condition, { Destination?: string }>>;

const ARN_SERVICES: Record<string, string> = { events: 'eventbridge', 'execute-api': 'apigateway', elasticloadbalancing: 'elbv2' };
export const arnService = (arn: string) => ARN_SERVICES[arn.split(':')[2]] ?? arn.split(':')[2] ?? '';
/** "arn:aws:dynamodb:…:table/orders/stream/2026…" → "orders"; "arn:aws:events:…:rule/nightly" → "nightly". */
export const arnName = (arn: string) => {
  const resource = arn.split(':').slice(5).join(':');
  return arnService(arn) === 'dynamodb' ? resource.split('/')[1] : resource.replace(/^(rule|stream|event-bus|function)[/:]/, '') || arn;
};

export const SERVICE_LABELS: Record<string, string> = {
  sqs: 'SQS', dynamodb: 'DynamoDB', kinesis: 'Kinesis', sns: 'SNS', eventbridge: 'EventBridge', s3: 'S3', apigateway: 'API Gateway', lambda: 'Lambda',
};
export const serviceLabel = (service: string) => SERVICE_LABELS[service] ?? service;

interface Statement { Sid?: string; Effect?: string; Principal?: string | { Service?: string | string[] }; Condition?: Record<string, Record<string, string | string[]>> }

/** Services that push events appear only in the function's resource policy, as in the AWS console. */
export function policyTriggers(policy: string | undefined): Trigger[] {
  if (!policy) return [];
  const statements: Statement[] = [JSON.parse(policy).Statement ?? []].flat();
  return statements.flatMap((s) => {
    const principal = typeof s.Principal === 'object' ? [s.Principal.Service ?? []].flat()[0] : undefined;
    if (s.Effect !== 'Allow' || !s.Sid || !principal) return [];
    const source = Object.values(s.Condition ?? {}).flatMap(Object.entries).find(([key]) => key.toLowerCase() === 'aws:sourcearn')?.[1];
    const arn = [source ?? []].flat()[0];
    const name = principal.split('.')[0];
    return [{ id: s.Sid, service: arn ? arnService(arn) : ARN_SERVICES[name] ?? name, source: arn ?? principal, mapping: false }];
  });
}

const absent = (e: unknown) => {
  if ((e as Error).name !== 'ResourceNotFoundException') throw e;
  return undefined;
};

export const functionPolicy = (send: Request, name: string): Promise<string | undefined> =>
  send('lambda', 'GetPolicy', { FunctionName: name }).then((r) => r.Policy, absent);
const invokeConfig = (send: Request, name: string): Promise<{ DestinationConfig?: DestinationConfig } | undefined> =>
  send('lambda', 'GetFunctionEventInvokeConfig', { FunctionName: name }).catch(absent);
export const functionUrl = (send: Request, name: string): Promise<string | undefined> =>
  send('lambda', 'GetFunctionUrlConfig', { FunctionName: name }).then((r) => r.FunctionUrl, absent);

export async function listDestinations(send: Request, name: string): Promise<Destination[]> {
  const config = (await invokeConfig(send, name))?.DestinationConfig ?? {};
  return (['OnSuccess', 'OnFailure'] as const).flatMap((condition) => {
    const arn = config[condition]?.Destination;
    return arn ? [{ condition, service: arnService(arn), arn }] : [];
  });
}

/** Sets or, without an ARN, removes one destination. The other destination and the retry settings stay as they are. */
export async function setDestination(send: Request, name: string, condition: Condition, arn?: string) {
  const config = await invokeConfig(send, name);
  await send('lambda', config ? 'UpdateFunctionEventInvokeConfig' : 'PutFunctionEventInvokeConfig', {
    FunctionName: name, DestinationConfig: { ...config?.DestinationConfig, [condition]: arn ? { Destination: arn } : {} },
  });
}

interface Notifications { LambdaFunctionConfigurations?: { Id?: string; LambdaFunctionArn?: string }[]; [key: string]: unknown }

/** S3 replaces the whole notification configuration, so always start from the current one. */
async function editNotifications(send: Request, bucket: string, edit: (current: NonNullable<Notifications['LambdaFunctionConfigurations']>) => object[]) {
  const { $metadata: _meta, ...current } = await send('s3', 'GetBucketNotificationConfiguration', { Bucket: bucket }) as Notifications;
  await send('s3', 'PutBucketNotificationConfiguration', {
    Bucket: bucket, NotificationConfiguration: { ...current, LambdaFunctionConfigurations: edit(current.LambdaFunctionConfigurations ?? []) },
  });
}

const ruleTarget = (arn: string) => {
  const path = arnName(arn).split('/');
  return { Rule: path.at(-1)!, ...(path.length > 1 && { EventBusName: path.slice(0, -1).join('/') }) };
};

const checkTargets = (r: { FailedEntryCount?: number; FailedEntries?: { ErrorMessage?: string }[] }) => {
  if (r.FailedEntryCount) throw new Error(r.FailedEntries?.[0]?.ErrorMessage ?? 'EventBridge rejected the target.');
};

export async function addTrigger(send: Request, name: string, functionArn: string, source: string, id: string) {
  const service = arnService(source);
  if (['sqs', 'dynamodb', 'kinesis'].includes(service)) {
    return send('lambda', 'CreateEventSourceMapping', {
      FunctionName: name, EventSourceArn: source, ...(service !== 'sqs' && { StartingPosition: 'LATEST' }),
    });
  }
  const principal = { sns: 'sns', eventbridge: 'events', s3: 's3' }[service];
  if (!principal) throw new Error('Choose a supported trigger source.');
  await send('lambda', 'AddPermission', {
    FunctionName: name, StatementId: id, Action: 'lambda:InvokeFunction', Principal: `${principal}.amazonaws.com`, SourceArn: source,
  });
  try {
    if (service === 'sns') await send('sns', 'Subscribe', { TopicArn: source, Protocol: 'lambda', Endpoint: functionArn });
    else if (service === 'eventbridge') checkTargets(await send('eventbridge', 'PutTargets', { ...ruleTarget(source), Targets: [{ Id: id, Arn: functionArn }] }));
    else await editNotifications(send, arnName(source), (current) => [...current, { Id: id, LambdaFunctionArn: functionArn, Events: ['s3:ObjectCreated:*'] }]);
  } catch (e) {
    // Without its source the permission would show up as a trigger that never fires.
    await send('lambda', 'RemovePermission', { FunctionName: name, StatementId: id });
    throw e;
  }
}

export async function removeTrigger(send: Request, name: string, functionArn: string, trigger: Trigger) {
  if (trigger.mapping) return send('lambda', 'DeleteEventSourceMapping', { UUID: trigger.id });
  const { service, source } = trigger;
  // The source may already be gone; its permission still has to be removed.
  const gone = (e: unknown) => { if (!/NotFound|NoSuchBucket/.test((e as Error).name)) throw e; };
  if (source.startsWith('arn:')) {
    if (service === 'sns') {
      let token: string | undefined;
      do {
        const page = await send('sns', 'ListSubscriptionsByTopic', { TopicArn: source, ...(token && { NextToken: token }) }).catch(gone);
        for (const s of page?.Subscriptions ?? []) if (s.Endpoint === functionArn) await send('sns', 'Unsubscribe', { SubscriptionArn: s.SubscriptionArn });
        token = page?.NextToken;
      } while (token);
    } else if (service === 'eventbridge') {
      const rule = ruleTarget(source);
      const targets = (await send('eventbridge', 'ListTargetsByRule', rule).catch(gone))?.Targets ?? [];
      const Ids = targets.filter((t: { Arn: string }) => t.Arn === functionArn).map((t: { Id: string }) => t.Id);
      if (Ids.length) checkTargets(await send('eventbridge', 'RemoveTargets', { ...rule, Ids }));
    } else if (service === 's3') {
      await editNotifications(send, arnName(source), (current) => current.filter((c) => c.LambdaFunctionArn !== functionArn)).catch(gone);
    }
  }
  await send('lambda', 'RemovePermission', { FunctionName: name, StatementId: trigger.id });
}
