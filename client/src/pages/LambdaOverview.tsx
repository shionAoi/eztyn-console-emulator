import { ReactNode, useState } from 'react';
import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { formatDate } from '../components/Display';
import ResourceTable from '../components/ResourceTable';
import { call, lastSegment, useAsync } from '../api';
import { useConfirmDelete, useNotify } from '../context';
import { Glyph, ServiceIcon } from '../icons';
import { FunctionConfig } from '../lambdaFunctions';
import { addTrigger, arnName, changing, Condition, Destination, removeTrigger, serviceLabel, setDestination, Trigger } from '../lambdaTriggers';
import { listQueues, listTopics } from '../messaging';
import { collectPages } from '../pagination';
import { listBuckets } from '../s3Objects';

type Source = 'sqs' | 'dynamodb' | 'kinesis' | 'sns' | 'eventbridge' | 's3' | 'lambda' | 'bus';
const SOURCES: Record<Source, string> = {
  sqs: 'SQS queue', dynamodb: 'DynamoDB stream', kinesis: 'Kinesis stream', sns: 'SNS topic', eventbridge: 'EventBridge rule', s3: 'S3 bucket',
  lambda: 'Lambda function', bus: 'EventBridge event bus',
};
const TRIGGERS: Source[] = ['sqs', 'sns', 'eventbridge', 's3', 'dynamodb', 'kinesis'];
const DESTINATIONS: Source[] = ['sqs', 'sns', 'lambda', 'bus'];

const arns = (service: string, operation: string, list: string, field: string) =>
  collectPages((input) => call(service, operation, input), {}, (page) => ((page[list] ?? []) as Record<string, string>[]).map((x) => x[field]));

function listArns(source: Source, functionArn: string): Promise<string[]> {
  switch (source) {
    case 'sqs': {
      const [, , , region, account] = functionArn.split(':');
      return listQueues((input) => call('sqs', 'ListQueues', input)).then((urls) => urls.map((url) => `arn:aws:sqs:${region}:${account}:${lastSegment(url)}`));
    }
    case 'sns': return listTopics((input) => call('sns', 'ListTopics', input)).then((topics) => topics.map((t) => t.TopicArn));
    case 's3': return listBuckets((input) => call('s3', 'ListBuckets', input)).then((buckets) => buckets.map((b) => `arn:aws:s3:::${b.Name}`));
    case 'eventbridge': return arns('eventbridge', 'ListRules', 'Rules', 'Arn');
    case 'bus': return arns('eventbridge', 'ListEventBuses', 'EventBuses', 'Arn');
    case 'dynamodb': return arns('dynamodb-streams', 'ListStreams', 'Streams', 'StreamArn');
    case 'kinesis': return arns('kinesis', 'ListStreams', 'StreamSummaries', 'StreamARN');
    case 'lambda': return arns('lambda', 'ListFunctions', 'Functions', 'FunctionArn');
  }
}

/** Picks an existing resource and connects it to the function. */
function ConnectModal({ title, sources, functionArn, conditions, onDismiss, onSubmit }: {
  title: string; sources: Source[]; functionArn: string; conditions?: boolean;
  onDismiss(): void; onSubmit(arn: string, condition: Condition): Promise<unknown>;
}) {
  const [source, setSource] = useState(sources[0]);
  const [arn, setArn] = useState<string>();
  const [condition, setCondition] = useState<Condition>('OnSuccess');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const resources = useAsync(() => listArns(source, functionArn), [source, functionArn]);
  const options = sources.map((value) => ({ value, label: SOURCES[value] }));
  const when = [{ value: 'OnSuccess', label: 'On success' }, { value: 'OnFailure', label: 'On failure' }];

  const submit = async () => {
    if (!arn) return setError(`Choose a resource: ${SOURCES[source]}.`);
    setBusy(true);
    setError(undefined);
    try {
      await onSubmit(arn, condition);
      onDismiss();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible header={title} onDismiss={() => !busy && onDismiss()}
      footer={<Box float="right"><SpaceBetween direction="horizontal" size="xs">
        <Button variant="link" disabled={busy} onClick={onDismiss}>Cancel</Button>
        <Button variant="primary" loading={busy} onClick={submit}>Add</Button>
      </SpaceBetween></Box>}>
      <SpaceBetween size="m">
        {conditions && <FormField label="Condition" description="Applies to asynchronous invocations. An existing destination for this condition is replaced.">
          <Select options={when} selectedOption={when.find((o) => o.value === condition)!} disabled={busy}
            onChange={({ detail }) => setCondition(detail.selectedOption.value as Condition)} />
        </FormField>}
        <FormField label={conditions ? 'Destination type' : 'Source'}>
          <Select options={options} selectedOption={options.find((o) => o.value === source)!} disabled={busy}
            onChange={({ detail }) => { setSource(detail.selectedOption.value as Source); setArn(undefined); setError(undefined); }} />
        </FormField>
        <FormField label={SOURCES[source]} description={source === 's3' ? 'Runs the function when an object is created.'
          : source === 'dynamodb' ? 'Only tables with streams enabled are listed.'
          : source === 'eventbridge' ? 'Rules on the default event bus.' : undefined}>
          <Select filteringType="auto" placeholder="Choose a resource" disabled={busy} empty="None found in this Region"
            statusType={resources.loading ? 'loading' : resources.error ? 'error' : 'finished'} loadingText="Loading resources" errorText="Resources unavailable"
            selectedOption={arn ? { value: arn, label: arnName(arn) } : null}
            options={(resources.data ?? []).map((value) => ({ value, label: arnName(value), description: value }))}
            onChange={({ detail }) => setArn(detail.selectedOption.value)} />
        </FormField>
        {error && <Alert type="error">{error}</Alert>}
      </SpaceBetween>
    </Modal>
  );
}

function Nodes({ items, onOpen }: { items: { service: string; name: string }[]; onOpen(): void }) {
  const services = [...new Set(items.map((i) => i.service))];
  return <>{services.map((service) => {
    const names = items.filter((i) => i.service === service).map((i) => i.name);
    return (
      <button key={service} type="button" className="lambda-node" onClick={onOpen}>
        <span className="node-title"><ServiceIcon id={service} />{serviceLabel(service)}<span>({names.length})</span></span>
        <small>{names.join(', ')}</small>
      </button>
    );
  })}</>;
}

export interface Connections { triggers: Trigger[]; destinations: Destination[] }

export function FunctionOverview({ config, connections, url, locked, onOpen, onChange }: {
  config: FunctionConfig; connections: Connections; url?: string; locked: boolean; onOpen(tab: string): void; onChange(): void;
}) {
  const notify = useNotify();
  const [adding, setAdding] = useState<'trigger' | 'destination'>();
  const name = config.FunctionName;
  const arn = String(config.FunctionArn);
  const { triggers, destinations } = connections;
  const layers = (config.Layers as unknown[] | undefined)?.length ?? 0;
  const done = (message: string) => { notify.success(message); onChange(); };
  const details: [string, ReactNode][] = [
    ['Description', config.Description || '-'],
    ['Last modified', config.LastModified ? formatDate(config.LastModified) : '-'],
    ['Function ARN', <CopyToClipboard variant="inline" textToCopy={arn} copyButtonAriaLabel="Copy ARN" copySuccessText="ARN copied" copyErrorText="Copy failed" />],
    ['Function URL', url ? <Link external href={url}>{url}</Link> : '-'],
  ];

  return (
    <Container header={<Header variant="h2">Function overview</Header>}>
      <div className="lambda-overview">
        <div className="lambda-diagram">
          <div className={`lambda-side${triggers.length ? ' linked' : ''}`}>
            <Nodes items={triggers.map((t) => ({ service: t.service, name: t.source.startsWith('arn:') ? arnName(t.source) : t.source }))} onOpen={() => onOpen('triggers')} />
            <Button iconName="add-plus" disabled={locked} onClick={() => setAdding('trigger')}>Add trigger</Button>
          </div>
          <div className="lambda-node lambda-function">
            <span className="node-title"><span data-service="lambda"><ServiceIcon id="lambda" size={26} /></span>{name}</span>
            <span className="node-layers"><Glyph name="layers" />Layers<span>({layers})</span></span>
          </div>
          <div className={`lambda-side${destinations.length ? ' linked' : ''}`}>
            <Nodes items={destinations.map((d) => ({ service: d.service, name: `${arnName(d.arn)} (${d.condition === 'OnSuccess' ? 'on success' : 'on failure'})` }))} onOpen={() => onOpen('destinations')} />
            <Button iconName="add-plus" disabled={locked} onClick={() => setAdding('destination')}>Add destination</Button>
          </div>
        </div>
        <KeyValuePairs columns={1} items={details.map(([label, value]) => ({ label, value }))} />
      </div>
      {adding === 'trigger' && <ConnectModal title="Add trigger" sources={TRIGGERS} functionArn={arn} onDismiss={() => setAdding(undefined)}
        onSubmit={async (source) => { await addTrigger(call, name, arn, source, `console-${crypto.randomUUID()}`); done(`Added trigger ${arnName(source)}`); }} />}
      {adding === 'destination' && <ConnectModal title="Add destination" conditions sources={DESTINATIONS} functionArn={arn} onDismiss={() => setAdding(undefined)}
        onSubmit={async (target, condition) => { await setDestination(call, name, condition, target); done(`Added destination ${arnName(target)}`); }} />}
    </Container>
  );
}

export function TriggersTab({ name, arn, items, loading, onChange }: { name: string; arn: string; items?: Trigger[]; loading: boolean; onChange(): void }) {
  const notify = useNotify();
  const confirm = useConfirmDelete();
  return <ResourceTable<Trigger> variant="container" title="Triggers" items={items} loading={loading} trackBy="id" onReload={onChange}
    columns={[
      { id: 'service', header: 'Service', sortingField: 'service', cell: (t) => serviceLabel(t.service) },
      { id: 'source', header: 'Source', sortingField: 'source', cell: (t) => t.source },
      { id: 'state', header: 'State', cell: (t) => t.state ?? '-' },
      { id: 'batch', header: 'Batch size', cell: (t) => t.batchSize ?? '-' },
    ]}
    actions={(t) => <Button disabled={!t || loading || changing(t)} onClick={async () => {
      if (t && await confirm({ type: 'trigger', name: t.source, warning: 'The source itself is kept. It stops invoking this function.' })
        && await notify.run(() => removeTrigger(call, name, arn, t), 'Trigger deleted')) onChange();
    }}>Delete</Button>} />;
}

export function DestinationsTab({ name, items, loading, onChange }: { name: string; items?: Destination[]; loading: boolean; onChange(): void }) {
  const notify = useNotify();
  const confirm = useConfirmDelete();
  return <ResourceTable<Destination> variant="container" title="Destinations" items={items} loading={loading} trackBy="condition" onReload={onChange}
    columns={[
      { id: 'condition', header: 'Condition', cell: (d) => (d.condition === 'OnSuccess' ? 'On success' : 'On failure') },
      { id: 'service', header: 'Service', cell: (d) => serviceLabel(d.service) },
      { id: 'arn', header: 'Destination', cell: (d) => d.arn },
    ]}
    actions={(d) => <Button disabled={!d || loading} onClick={async () => {
      if (d && await confirm({ type: 'destination', name: d.arn, warning: 'The resource itself is kept. It stops receiving results from this function.' })
        && await notify.run(() => setDestination(call, name, d.condition), 'Destination deleted')) onChange();
    }}>Delete</Button>} />;
}
