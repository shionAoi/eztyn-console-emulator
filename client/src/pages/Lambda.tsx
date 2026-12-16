import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import Textarea from '@cloudscape-design/components/textarea';
import ResourceTable from '../components/ResourceTable';
import { Details, formatDate, Json, Value } from '../components/Display';
import { call, useAsync } from '../api';
import { useConfirmDelete, useNotify } from '../context';
import { collectPages } from '../pagination';
import { FunctionConfig, invokeInput, isUpdating, versionInput } from '../lambdaFunctions';
import { arnService, changing, functionPolicy, functionUrl, listDestinations, policyTriggers, type Trigger } from '../lambdaTriggers';
import { DestinationsTab, FunctionOverview, TriggersTab } from './LambdaOverview';
import { DeployModal, EditMode, FunctionEditor } from './LambdaForms';

function useDeleteFunction() {
  const confirm = useConfirmDelete();
  const notify = useNotify();
  return async (name: string) => {
    if (!await confirm({ type: 'function', name, warning: 'This removes all versions and aliases of the function.' })) return false;
    return notify.run(() => call('lambda', 'DeleteFunction', { FunctionName: name }), `Deleted function ${name}`);
  };
}

export function LambdaFunctions() {
  const navigate = useNavigate();
  const remove = useDeleteFunction();
  const [creating, setCreating] = useState(false);
  const { data, loading, reload } = useAsync(() => collectPages(
    input => call('lambda', 'ListFunctions', input), {}, page => (page.Functions ?? []) as FunctionConfig[],
  ), []);
  return (
    <>
      <ResourceTable<FunctionConfig>
        actions={selected => <>
          <Button disabled={!selected || loading} onClick={async () => {
            if (selected && await remove(selected.FunctionName)) reload();
          }}>Delete</Button>
          <Button variant="primary" onClick={() => setCreating(true)}>Create function</Button>
        </>}
        title="Functions"
        items={data}
        loading={loading}
        trackBy="FunctionName"
        onReload={reload}
        columns={[
          { id: 'name', header: 'Function name', sortingField: 'FunctionName', cell: (f) => <Link href={`/lambda/functions/${f.FunctionName}`} onFollow={(e) => { e.preventDefault(); navigate(`/lambda/functions/${f.FunctionName}`); }}>{f.FunctionName}</Link> },
          { id: 'runtime', header: 'Runtime', sortingField: 'Runtime', cell: (f) => f.Runtime ?? f.PackageType ?? '-' },
          { id: 'state', header: 'State', sortingField: 'State', cell: f => <Value field="State" value={f.State} /> },
          { id: 'handler', header: 'Handler', cell: (f) => f.Handler ?? '-' },
          { id: 'memory', header: 'Memory (MB)', cell: (f) => f.MemorySize ?? '-' },
          { id: 'modified', header: 'Last modified', sortingField: 'LastModified', cell: (f) => (f.LastModified ? formatDate(f.LastModified) : '-') },
        ]}
      />
      {creating && <DeployModal onDismiss={() => setCreating(false)} onSuccess={reload} />}
    </>
  );
}

interface InvokeResult { StatusCode?: number; FunctionError?: string; Payload?: string; LogResult?: string; ExecutedVersion?: string }

function TestTab({ name, version }: { name: string; version?: string }) {
  const notify = useNotify();
  const [event, setEvent] = useState('{\n  "key": "value"\n}');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<InvokeResult>();

  const invoke = async () => {
    let input;
    try { input = invokeInput(name, event, version); } catch (e) { return notify.error({ name: 'Invalid JSON', message: (e as Error).message }); }
    setBusy(true);
    setResult(undefined);
    try {
      setResult(await call<InvokeResult>('lambda', 'Invoke', input));
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2" actions={<Button variant="primary" loading={busy} onClick={invoke}>Test</Button>}>Test event</Header>}>
        <div className="mono"><Textarea value={event} onChange={({ detail }) => setEvent(detail.value)} rows={12} spellcheck={false} /></div>
      </Container>
      {result && (
        <Container header={<Header variant="h2">Execution result</Header>}>
          <SpaceBetween size="m">
            {result.FunctionError
              ? <StatusIndicator type="error">Failed: {result.FunctionError} (status {result.StatusCode})</StatusIndicator>
              : <StatusIndicator type="success">Succeeded (status {result.StatusCode})</StatusIndicator>}
            {result.ExecutedVersion && <Box>Executed version: {result.ExecutedVersion}</Box>}
            <Box variant="h4">Response</Box>
            <Json value={result.Payload ?? ''} />
            {result.LogResult && (<><Box variant="h4">Log output</Box><pre className="json">{atob(result.LogResult)}</pre></>)}
          </SpaceBetween>
        </Container>
      )}
    </SpaceBetween>
  );
}

function Versions({ current, refresh }: { current: FunctionConfig; refresh(): void }) {
  const name = current.FunctionName;
  const notify = useNotify();
  const confirm = useConfirmDelete();
  const [publishing, setPublishing] = useState(false);
  const [testing, setTesting] = useState<string>();
  const versions = useAsync(() => collectPages(
    input => call('lambda', 'ListVersionsByFunction', input), { FunctionName: name },
    page => (page.Versions ?? []) as FunctionConfig[],
  ), [name]);

  const remove = async (version: string) => {
    const target = versionInput(name, version);
    if (await confirm({ type: 'function version', name: `${name}:${version}`, warning: 'Only this published version will be removed.' }) &&
        await notify.run(() => call('lambda', 'DeleteFunction', target), `Deleted version ${version}`)) versions.reload();
  };

  return (
    <>
      <ResourceTable<FunctionConfig>
        variant="container" title="Versions" items={versions.data} loading={versions.loading}
        onReload={versions.reload} trackBy="Version"
        columns={[
          { id: 'version', header: 'Version', cell: item => item.Version ?? '-' },
          { id: 'description', header: 'Description', cell: item => item.Description ?? '-' },
          { id: 'modified', header: 'Last modified', sortingField: 'LastModified', cell: item => item.LastModified ? formatDate(item.LastModified) : '-' },
        ]}
        actions={selected => {
          const version = selected?.Version;
          const enabled = version && /^[1-9]\d*$/.test(version) && !versions.loading;
          return <>
            <Button disabled={!enabled} onClick={() => setTesting(version)}>Test</Button>
            <Button disabled={!enabled} onClick={() => version && remove(version)}>Delete</Button>
            <Button variant="primary" disabled={isUpdating(current)} onClick={() => setPublishing(true)}>Publish new version</Button>
          </>;
        }}
      />
      {testing && <Modal visible size="large" header={`Test ${name}:${testing}`} onDismiss={() => setTesting(undefined)}>
        <TestTab name={name} version={testing} />
      </Modal>}
      {publishing && <FunctionEditor current={current} mode="publish" onDismiss={() => setPublishing(false)}
        onSuccess={() => { versions.reload(); refresh(); }} />}
    </>
  );
}

export function LambdaFunction() {
  const name = useParams().name!;
  return <FunctionDetail key={name} name={name} />;
}

function FunctionDetail({ name }: { name: string }) {
  const navigate = useNavigate();
  const remove = useDeleteFunction();
  const [editing, setEditing] = useState<{ mode: EditMode; current: FunctionConfig }>();
  const fn = useAsync(() => call<{ Configuration?: FunctionConfig; Concurrency?: { ReservedConcurrentExecutions?: number } }>('lambda', 'GetFunction', { FunctionName: name }), [name]);
  const triggers = useAsync(async () => {
    const [mappings, policy] = await Promise.all([
      collectPages(input => call('lambda', 'ListEventSourceMappings', input), { FunctionName: name },
        page => (page.EventSourceMappings ?? []) as { UUID: string; EventSourceArn?: string; State?: string; BatchSize?: number }[]),
      functionPolicy(call, name),
    ]);
    return [...mappings.map((m): Trigger => ({
      id: m.UUID, source: m.EventSourceArn ?? 'Self-managed source', service: arnService(m.EventSourceArn ?? ''), state: m.State, batchSize: m.BatchSize, mapping: true,
    })), ...policyTriggers(policy)];
  }, [name]);
  const settling = triggers.data?.some(changing);
  useEffect(() => {
    if (!settling || triggers.loading) return;
    const timer = window.setTimeout(triggers.reload, 2000);
    return () => window.clearTimeout(timer);
  }, [settling, triggers.loading, triggers.reload]);
  const destinations = useAsync(() => listDestinations(call, name), [name]);
  const url = useAsync(() => functionUrl(call, name), [name]);
  const [tab, setTab] = useState('test');
  const notify = useNotify();
  const confirm = useConfirmDelete();
  const cfg = fn.data?.Configuration;
  const updating = cfg && isUpdating(cfg);
  const locked = !cfg || fn.loading || updating;
  useEffect(() => {
    if (!updating || fn.loading) return;
    const timer = window.setTimeout(fn.reload, 3000);
    return () => window.clearTimeout(timer);
  }, [updating, fn.loading, fn.reload]);
  const reserved = fn.data?.Concurrency?.ReservedConcurrentExecutions;
  const throttled = reserved === 0;
  const status = cfg && (
    <span className="inline-details">
      <span>State: <Value field="State" value={cfg.State} /></span>
      <span>Last update: <Value field="LastUpdateStatus" value={cfg.LastUpdateStatus} /></span>
      {throttled && <StatusIndicator type="warning">Throttled: invocations are blocked</StatusIndicator>}
      {updating && <span>Waiting for Lambda before allowing changes.</span>}
      {cfg.State === 'Failed' && cfg.StateReason}
      {cfg.LastUpdateStatus === 'Failed' && cfg.LastUpdateStatusReason}
    </span>
  );
  const env = Object.entries(cfg?.Environment?.Variables ?? {}).map(([key, value]) => ({ key, value }));
  const logGroup = cfg?.LoggingConfig?.LogGroup ?? `/aws/lambda/${name}`;
  const refresh = () => { fn.reload(); triggers.reload(); destinations.reload(); url.reload(); };
  const throttle = async () => {
    if (!throttled && !await confirm({ type: 'function', name, verb: 'Throttle',
      warning: `This stops every invocation by setting reserved concurrency to 0.${reserved ? ` The current value, ${reserved}, is not kept.` : ''}` })) return;
    if (await notify.run(() => throttled ? call('lambda', 'DeleteFunctionConcurrency', { FunctionName: name })
      : call('lambda', 'PutFunctionConcurrency', { FunctionName: name, ReservedConcurrentExecutions: 0 }), throttled ? 'Throttle removed' : `Throttled ${name}`)) fn.reload();
  };
  const edit = (mode: EditMode) => { if (cfg) setEditing({ mode, current: cfg }); };
  const actions = (
    <SpaceBetween direction="horizontal" size="xs">
      <Button iconName="refresh" ariaLabel="Refresh function" loading={fn.loading} onClick={refresh} />
      <Button disabled={!cfg || fn.loading} onClick={throttle}>{throttled ? 'Remove throttle' : 'Throttle'}</Button>
      <Button iconName="copy" disabled={!cfg} onClick={() => notify.run(() => navigator.clipboard.writeText(String(cfg?.FunctionArn)), 'ARN copied')}>Copy ARN</Button>
      <ButtonDropdown
        items={[
          { id: 'logs', text: 'View logs' },
          { id: 'code', text: 'Update code', disabled: locked },
          { id: 'delete', text: 'Delete function', disabled: !cfg || fn.loading },
        ]}
        onItemClick={async ({ detail }) => {
          if (detail.id === 'logs') navigate(`/logs/${encodeURIComponent(logGroup)}`);
          else if (detail.id === 'code') edit('code');
          else if (await remove(name)) navigate('/lambda');
        }}>Actions</ButtonDropdown>
    </SpaceBetween>
  );

  return (
    <ContentLayout header={<Header variant="h1" description={status} actions={actions}>{name}</Header>}>
      <SpaceBetween size="l">
        {cfg && <FunctionOverview config={cfg} connections={{ triggers: triggers.data ?? [], destinations: destinations.data ?? [] }} url={url.data}
          locked={!!locked} onOpen={setTab} onChange={refresh} />}
        <Tabs activeTabId={tab} onChange={({ detail }) => setTab(detail.activeTabId)}
          tabs={[
            { id: 'test', label: 'Test', content: <TestTab name={name} /> },
            {
              id: 'config', label: 'Configuration',
              content: (
                <Container header={<Header variant="h2" actions={
                  <Button disabled={locked} onClick={() => edit('config')}>Edit</Button>
                }>General configuration</Header>}>
                  {fn.error ? <StatusIndicator type="error">Configuration unavailable</StatusIndicator> :
                    <Details data={cfg} keys={['FunctionArn', 'Runtime', 'Handler', 'Role', 'MemorySize', 'Timeout', 'CodeSize', 'State', 'LastUpdateStatus', 'LastModified', 'Architectures', 'PackageType', 'Description']} />}
                </Container>
              ),
            },
            {
              id: 'env', label: 'Environment variables',
              content: <Table variant="container" loading={fn.loading} header={<Header variant="h2" counter={`(${env.length})`} actions={
                <Button disabled={locked || Boolean(cfg?.Environment?.Error)} onClick={() => edit('environment')}>Edit</Button>
              }>Environment variables</Header>} items={env}
                columnDefinitions={[{ id: 'k', header: 'Key', cell: (e) => e.key }, { id: 'v', header: 'Value', cell: (e) => e.value }]}
                empty={fn.error || cfg?.Environment?.Error ? 'Environment variables unavailable' : 'No environment variables'} />,
            },
            { id: 'triggers', label: 'Triggers', disabled: !cfg, content: <TriggersTab name={name} arn={String(cfg?.FunctionArn)} items={triggers.data} loading={triggers.loading} onChange={refresh} /> },
            { id: 'destinations', label: 'Destinations', content: <DestinationsTab name={name} items={destinations.data} loading={destinations.loading} onChange={refresh} /> },
            { id: 'versions', label: 'Versions', disabled: !cfg, content: cfg && <Versions current={cfg} refresh={fn.reload} /> },
            { id: 'raw', label: 'JSON', content: <Container><Json value={fn.data} maxHeight={800} /></Container> },
          ]}
        />
      </SpaceBetween>
      {editing && <FunctionEditor {...editing} onDismiss={() => setEditing(undefined)} onSuccess={fn.reload} />}
    </ContentLayout>
  );
}
