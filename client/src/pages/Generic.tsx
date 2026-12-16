import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import ResourceTable from '../components/ResourceTable';
import RequestEditor from '../components/RequestEditor';
import { Json, Value } from '../components/Display';
import { call, isNotImplemented, useAsync } from '../api';
import { useConfirmDelete, useNotify } from '../context';
import { fillAction, getPath, humanize, idInput, loadResourceRows, matchesSelection, ResourceAction, ResourceDef, serviceById, serviceHome, ServiceDef } from '../catalog';
import { Limited } from '../components/Limited';
import { operationLimit } from '../limits';
import { parseRequest } from '../requestFields';

type Item = Record<string, unknown>;

export async function listResource(svc: ServiceDef, res: ResourceDef): Promise<Item[]> {
  return loadResourceRows(res, (operation, input) => call(svc.sdk, operation, input));
}

const idOf = (res: ResourceDef, item: Item) => (res.key ? String(getPath(item, res.key) ?? '') : JSON.stringify(item));
const nameOf = (res: ResourceDef, item: Item) => String(getPath(item, res.columns[0]) ?? idOf(res, item));
const lastPart = (s: string) => (s.startsWith('arn:') ? s.split(/[:/]/).pop() ?? s : s);

/** "Customer managed keys" → "customer managed key". */
export const singular = (name: string) =>
  name.replace(/^(Your|All) /, '').replace(/ies$/, 'y').replace(/([^s])s$/, '$1').replace(/(sse|xe|che|she)s$/, '$1').toLowerCase()
    .replace(/\b(vpc|api|ip|acl|ami|etl|ca)\b/gi, (m) => m.toUpperCase());

const detailHref = (svc: ServiceDef, res: ResourceDef, id: string) => `/${svc.id}/${res.id}/${encodeURIComponent(id)}`;

function useResource() {
  const params = useParams();
  const svc = serviceById(params.service);
  const res = svc?.resources.find((r) => r.id === params.resource);
  return { svc, res, id: params.id };
}

export function ServiceLanding() {
  const { svc } = useResource();
  if (!svc) return <NotFound />;
  return <Navigate to={serviceHome(svc)} replace />;
}

export function NotFound() {
  return (
    <ContentLayout header={<Header variant="h1">Page not found</Header>}>
      <Alert type="info" header="This page doesn't exist">Use the Services menu or search to find a service.</Alert>
    </ContentLayout>
  );
}

export function ResourceList() {
  const { svc, res } = useResource();
  if (!svc) return <NotFound />;
  if (!res) return <Navigate to={serviceHome(svc)} replace />;
  return <ResourceListView key={`${svc.id}/${res.id}`} svc={svc} res={res} />;
}

function RequestModal({ service, label, operation, template, id, onDismiss, onDone }: {
  service: string; label: string; operation: string; template: Item; id?: string;
  onDismiss(): void; onDone(): void;
}) {
  const notify = useNotify();
  const [payload, setPayload] = useState(() => JSON.stringify(id ? fillAction(template, id) : template, null, 2));
  const [valid, setValid] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<Error>();
  const warning = operation === 'TerminateInstances' ? 'Terminating this instance cannot be undone.'
    : operation === 'ScheduleKeyDeletion' ? 'This key will become unavailable immediately and be deleted after the waiting period.'
    : operation === 'SuspendProcesses' ? 'Suspending scaling processes may prevent this group from replacing unhealthy instances.'
    : operation.startsWith('Put') ? 'If a resource already has this name, this request can replace its configuration.'
    : undefined;
  const disabled = !valid || (!!warning && confirmation !== 'confirm');

  const submit = async () => {
    if (busy || disabled) return;
    setError(undefined);
    setBusy(true);
    try {
      const input = parseRequest(payload);
      if (id && !matchesSelection(template, id, input)) throw new Error('Keep the selected resource identifier unchanged. To target a different resource, select it in the list.');
      await call(service, operation, input);
      notify.success(`${label}: request succeeded`);
      onDismiss();
      onDone();
    } catch (e) {
      setError(e as Error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible size="large" header={label} onDismiss={() => { if (!busy) onDismiss(); }}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" disabled={busy} onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={busy} disabled={disabled} onClick={submit}>{label}</Button>
          </SpaceBetween>
        </Box>
      }>
      <SpaceBetween size="m">
        {operationLimit(service, operation) && <Alert type="error" header="This request will not work">{operationLimit(service, operation)}</Alert>}
        <Box>{operation} request{id && <> for <strong>{id}</strong></>}</Box>
        <RequestEditor service={service} operation={operation} value={payload} onValidityChange={setValid}
          onChange={next => { setPayload(next); setConfirmation(''); setError(undefined); }} />
        {warning && (
          <Alert type="warning" header={warning}>
            <Box>Type <strong>confirm</strong> to proceed.</Box>
            <Input ariaLabel="Type confirm to proceed" value={confirmation} onChange={({ detail }) => setConfirmation(detail.value)} />
          </Alert>
        )}
        {error && <Alert type={isNotImplemented(error) ? 'warning' : 'error'}
          header={isNotImplemented(error) ? 'This operation is not supported by aws-emulator' : error.name}>{error.message}</Alert>}
      </SpaceBetween>
    </Modal>
  );
}

function ResourceActions({ svc, res, id, onDone }: { svc: ServiceDef; res: ResourceDef; id?: string; onDone(): void }) {
  const [action, setAction] = useState<ResourceAction>();
  if (!res.actions?.length) return null;
  return (
    <>
      <ButtonDropdown
        disabled={!id}
        items={res.actions.map(([label], i) => ({ id: String(i), text: label }))}
        renderItem={({ item }) => {
          const reason = item.type === 'action' && operationLimit(svc.sdk, res.actions![Number(item.option.id)][1]);
          return reason ? <div className="limit-item"><Limited reason={reason} open={item.highlighted}>{item.option.text}</Limited></div> : null;
        }}
        onItemClick={({ detail }) => setAction(res.actions![Number(detail.id)])}
      >
        Actions
      </ButtonDropdown>
      {action && id && (
        <RequestModal key={id} service={svc.sdk} label={action[0]} operation={action[1]} template={action[2]}
          id={id} onDismiss={() => setAction(undefined)} onDone={onDone} />
      )}
    </>
  );
}

function ResourceListView({ svc, res }: { svc: ServiceDef; res: ResourceDef }) {
  const navigate = useNavigate();
  const notify = useNotify();
  const confirmDelete = useConfirmDelete();
  const [creating, setCreating] = useState(false);
  const { data, loading, error, reload } = useAsync(() => listResource(svc, res), [svc, res]);
  const type = singular(res.name);

  const createLimit = res.create && operationLimit(svc.sdk, res.create[0]);
  const create = res.create && <Button variant={createLimit ? 'normal' : 'primary'} onClick={() => setCreating(true)}><Limited reason={createLimit}>Create {type}</Limited></Button>;

  const remove = async (item: Item) => {
    const [op, field, extra] = res.del!;
    if (await confirmDelete({ type, name: nameOf(res, item) })
      && await notify.run(() => call(svc.sdk, op, idInput(field, idOf(res, item), extra)), `Successfully deleted ${type} ${nameOf(res, item)}`)) reload();
  };

  return (
    <SpaceBetween size="m">
      {isNotImplemented(error) && (
        <Alert type="warning" header={`${res.name} are not supported by this aws-emulator version`}>{(error as Error).message}</Alert>
      )}
      <ResourceTable<Item>
        title={res.name}
        items={data}
        loading={loading}
        trackBy={(i) => idOf(res, i)}
        onReload={reload}
        emptyAction={create}
        columns={res.columns.map((path, i) => ({
          id: path,
          header: humanize(path),
          sortingComparator: (a: Item, b: Item) => String(getPath(a, path) ?? '').localeCompare(String(getPath(b, path) ?? ''), undefined, { numeric: true }),
          cell: (item: Item) => {
            if (i === 0 && !res.noDetail) {
              const href = detailHref(svc, res, idOf(res, item));
              return <Link href={href} onFollow={(e) => { e.preventDefault(); navigate(href); }}>{lastPart(String(getPath(item, path) ?? idOf(res, item)))}</Link>;
            }
            return <Value field={path} value={getPath(item, path)} />;
          },
        }))}
        actions={(sel) => (
          <>
            {!res.noDetail && <Button disabled={!sel} onClick={() => sel && navigate(detailHref(svc, res, idOf(res, sel)))}>View details</Button>}
            <ResourceActions svc={svc} res={res} id={sel && idOf(res, sel)} onDone={reload} />
            {res.del && <Button disabled={!sel} onClick={() => sel && remove(sel)}><Limited reason={operationLimit(svc.sdk, res.del[0])}>Delete</Limited></Button>}
            {create}
          </>
        )}
      />
      {creating && res.create && (
        <RequestModal service={svc.sdk} label={`Create ${type}`} operation={res.create[0]} template={res.create[1]}
          onDismiss={() => setCreating(false)} onDone={reload} />
      )}
    </SpaceBetween>
  );
}

async function describe(svc: ServiceDef, res: ResourceDef, id: string): Promise<Item | undefined> {
  if (res.get) {
    const [op, field, path, extra] = res.get;
    try {
      const out = await call(svc.sdk, op, idInput(field, id, extra));
      if (path) return getPath(out, path) as Item | undefined;
      const { $metadata: _meta, ...rest } = out;
      return rest;
    } catch (e) {
      if (!isNotImplemented(e)) throw e;
      // Fall back to the list row when the describe call isn't implemented.
    }
  }
  return (await listResource(svc, res)).find((i) => idOf(res, i) === id);
}

const isScalar = (v: unknown) => v === null || typeof v !== 'object' || (Array.isArray(v) && v.every((x) => typeof x !== 'object'));

export function ResourceDetail() {
  const { svc, res, id } = useResource();
  if (!svc || !res || !id) return <NotFound />;
  return <ResourceDetailView key={`${svc.id}/${res.id}/${id}`} svc={svc} res={res} id={id} />;
}

function ResourceDetailView({ svc, res, id }: { svc: ServiceDef; res: ResourceDef; id: string }) {
  const navigate = useNavigate();
  const notify = useNotify();
  const confirmDelete = useConfirmDelete();
  const { data, loading, error, reload } = useAsync(() => describe(svc, res, id), [svc, res, id]);
  const type = singular(res.name);
  const name = data ? lastPart(nameOf(res, data)) : lastPart(id);

  const scalars = Object.entries(data ?? {}).filter(([k, v]) => isScalar(v) && !/^tags$/i.test(k));
  const nested = Object.entries(data ?? {}).filter(([k, v]) => !isScalar(v) && !/^tags$/i.test(k));
  const rawTags = (data?.Tags ?? data?.tags ?? data?.TagList) as unknown;
  const tags = Array.isArray(rawTags)
    ? (rawTags as { Key?: string; Value?: string; key?: string; value?: string }[]).map((t) => ({ key: t.Key ?? t.key ?? '', value: t.Value ?? t.value ?? '' }))
    : rawTags && typeof rawTags === 'object' ? Object.entries(rawTags as Record<string, string>).map(([key, value]) => ({ key, value })) : [];

  const remove = async () => {
    const [op, field, extra] = res.del!;
    if (await confirmDelete({ type, name }) && await notify.run(() => call(svc.sdk, op, idInput(field, id, extra)), `Successfully deleted ${type} ${name}`)) {
      navigate(`/${svc.id}/${res.id}`);
    }
  };

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={name !== id ? id : undefined}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button iconName="refresh" ariaLabel="Refresh" onClick={reload} />
              <ResourceActions svc={svc} res={res} id={data ? id : undefined} onDone={reload} />
              {res.del && <Button onClick={remove} disabled={!data}><Limited reason={operationLimit(svc.sdk, res.del[0])}>Delete</Limited></Button>}
            </SpaceBetween>
          }
        >
          {name}
        </Header>
      }
    >
      {loading && !data ? (
        <Container><StatusIndicator type="loading">Loading {type}</StatusIndicator></Container>
      ) : !data ? (
        <Alert type={isNotImplemented(error) ? 'warning' : 'error'} header={`Unable to load ${type}`}>
          {error ? (error as Error).message : `${type} "${id}" was not found. It may have been deleted.`}
        </Alert>
      ) : (
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Summary</Header>}>
            <KeyValuePairs columns={3} items={scalars.map(([k, v]) => ({ label: humanize(k), value: <Value field={k} value={v} /> }))} />
          </Container>
          <Tabs
            tabs={[
              {
                id: 'configuration', label: 'Configuration',
                content: nested.length ? (
                  <SpaceBetween size="l">
                    {nested.map(([k, v]) => (
                      <Container key={k} header={<Header variant="h3">{humanize(k)}</Header>}>
                        {!Array.isArray(v) && Object.values(v as Item).every(isScalar)
                          ? <KeyValuePairs columns={3} items={Object.entries(v as Item).map(([k2, v2]) => ({ label: humanize(k2), value: <Value field={k2} value={v2} /> }))} />
                          : <Json value={v} maxHeight={400} />}
                      </Container>
                    ))}
                  </SpaceBetween>
                ) : <Container><Box color="text-status-inactive">No additional configuration</Box></Container>,
              },
              {
                id: 'tags', label: `Tags (${tags.length})`,
                content: (
                  <Table variant="container" header={<Header variant="h2" counter={`(${tags.length})`}>Tags</Header>} items={tags}
                    columnDefinitions={[{ id: 'k', header: 'Key', cell: (t) => t.key }, { id: 'v', header: 'Value', cell: (t) => t.value || '-' }]}
                    empty={<Box textAlign="center" color="inherit"><b>No tags</b><Box color="inherit">No tags associated with the resource.</Box></Box>} />
                ),
              },
              { id: 'json', label: 'JSON', content: <Container><Json value={data} maxHeight={900} /></Container> },
            ]}
          />
        </SpaceBetween>
      )}
    </ContentLayout>
  );
}
