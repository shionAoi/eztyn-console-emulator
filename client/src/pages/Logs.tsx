import { ReactNode, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown, { ButtonDropdownProps } from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import Modal from '@cloudscape-design/components/modal';
import Multiselect from '@cloudscape-design/components/multiselect';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import Textarea from '@cloudscape-design/components/textarea';
import Toggle from '@cloudscape-design/components/toggle';
import ResourceTable from '../components/ResourceTable';
import FormModal, { Field } from '../components/FormModal';
import { formatDate, Json } from '../components/Display';
import { collectPages, logCursor } from '../pagination';
import { call, pretty, useAsync } from '../api';
import { useConfirmDelete, useNotify } from '../context';

const LOGS = 'cloudwatch-logs';

interface Group {
  logGroupName: string; logGroupArn?: string; arn?: string; creationTime?: number; retentionInDays?: number; storedBytes?: number;
  metricFilterCount?: number; kmsKeyId?: string; dataProtectionStatus?: string; logGroupClass?: string;
  deletionProtectionEnabled?: boolean; bearerTokenAuthenticationEnabled?: boolean;
}
interface Stream { logStreamName: string; lastEventTimestamp?: number; creationTime?: number; storedBytes?: number }
interface LogEvent { timestamp: number; message: string; logStreamName?: string; eventId?: string }

const time = (t?: number) => (t ? formatDate(t) : '-');
const RETENTION = ['Never expire', ...[1, 3, 5, 7, 14, 30, 60, 90, 120, 150, 180, 365, 400, 545, 731, 1096, 1827, 2192, 2557, 2922, 3288, 3653].map((d) => `${d} days`)];
const retentionText = (d?: number) => (d ? `${d} days` : 'Never expire');
const bytes = (n = 0) => (n < 1024 ? `${n} bytes` : n < 1024 ** 2 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 ** 2).toFixed(1)} MB`);
const groupHref = (name: string, tab?: string) => `/logs/${encodeURIComponent(name)}${tab ? `?tab=${tab}` : ''}`;
const eventsHref = (group: string, stream?: string, tail = false) =>
  `/logs/${encodeURIComponent(group)}/events${stream || tail ? '?' + new URLSearchParams({ ...(stream ? { stream } : {}), ...(tail ? { tail: '1' } : {}) }) : ''}`;

function relative(t?: number) {
  if (!t) return '-';
  const s = (Date.now() - t) / 1000;
  const units: [number, string][] = [[31536000, 'year'], [2592000, 'month'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
  for (const [n, u] of units) if (s >= n) { const v = Math.floor(s / n); return `${v} ${u}${v > 1 ? 's' : ''} ago`; }
  return 'Just now';
}

function OnOff({ on }: { on?: boolean }) {
  return on ? <StatusIndicator type="success">On</StatusIndicator> : <StatusIndicator type="stopped">Off</StatusIndicator>;
}

async function setRetention(group: string, value: string) {
  return value === 'Never expire'
    ? call(LOGS, 'DeleteRetentionPolicy', { logGroupName: group })
    : call(LOGS, 'PutRetentionPolicy', { logGroupName: group, retentionInDays: parseInt(value, 10) });
}

// ---------------------------------------------------------------- Log groups list

export function LogGroups() {
  const navigate = useNavigate();
  const notify = useNotify();
  const confirmDelete = useConfirmDelete();
  const [modal, setModal] = useState<'create' | { retention: Group }>();
  const { data, loading, reload } = useAsync(() => collectPages(input => call(LOGS, 'DescribeLogGroups', input), {}, r => (r.logGroups ?? []) as Group[]), []);

  const onAction = async (id: string, sel: Group) => {
    if (id === 'retention') setModal({ retention: sel });
    if (id === 'insights') navigate(`/logs-insights?${new URLSearchParams({ group: sel.logGroupName })}`);
    if (id === 'delete' && await confirmDelete({ type: 'log group', name: sel.logGroupName, warning: 'All log streams and log events in the log group are deleted.' })
      && await notify.run(() => call(LOGS, 'DeleteLogGroup', { logGroupName: sel.logGroupName }), `Successfully deleted log group ${sel.logGroupName}`)) reload();
  };

  return (
    <>
      <ResourceTable<Group>
        title="Log groups"
        items={data}
        loading={loading}
        trackBy="logGroupName"
        onReload={reload}
        columns={[
          { id: 'name', header: 'Log group', sortingField: 'logGroupName', cell: (g) => <Link href={groupHref(g.logGroupName)} onFollow={(e) => { e.preventDefault(); navigate(groupHref(g.logGroupName)); }}>{g.logGroupName}</Link> },
          { id: 'class', header: 'Log class', cell: (g) => (g.logGroupClass === 'INFREQUENT_ACCESS' ? 'Infrequent Access' : 'Standard') },
          { id: 'dp', header: 'Data protection', cell: (g) => (g.dataProtectionStatus ? <StatusIndicator type={g.dataProtectionStatus === 'ACTIVATED' ? 'success' : 'stopped'}>{g.dataProtectionStatus.toLowerCase()}</StatusIndicator> : '-') },
          { id: 'retention', header: 'Retention', sortingField: 'retentionInDays', cell: (g) => retentionText(g.retentionInDays) },
          { id: 'mf', header: 'Metric filters', cell: (g) => g.metricFilterCount ?? 0 },
          { id: 'bytes', header: 'Stored bytes', sortingField: 'storedBytes', cell: (g) => bytes(g.storedBytes) },
          { id: 'dlp', header: 'Deletion protection', cell: (g) => <OnOff on={g.deletionProtectionEnabled} /> },
          { id: 'kms', header: 'KMS key ID', cell: (g) => g.kmsKeyId ?? '-' },
          { id: 'created', header: 'Creation time', sortingField: 'creationTime', cell: (g) => time(g.creationTime) },
        ]}
        actions={(sel) => (
          <>
            <ButtonDropdown
              disabled={!sel}
              items={[
                { id: 'retention', text: 'Edit retention setting' },
                { id: 'insights', text: 'View in Logs Insights' },
                { id: 'delete', text: 'Delete log group' },
              ]}
              onItemClick={({ detail }) => sel && onAction(detail.id, sel)}
            >
              Actions
            </ButtonDropdown>
            <Button variant="primary" onClick={() => setModal('create')}>Create log group</Button>
          </>
        )}
      />
      {modal === 'create' && (
        <FormModal
          title="Create log group"
          fields={[
            { key: 'name', label: 'Log group name' },
            { key: 'retention', label: 'Retention setting', options: RETENTION },
            { key: 'class', label: 'Log class', options: ['STANDARD', 'INFREQUENT_ACCESS'] },
            { key: 'kms', label: 'KMS key ARN', optional: true, description: 'Encrypt log data with an existing KMS key.' },
          ]}
          onDismiss={() => setModal(undefined)}
          onSubmit={async (v) => {
            await call(LOGS, 'CreateLogGroup', { logGroupName: v.name, logGroupClass: v.class, kmsKeyId: v.kms || undefined });
            if (v.retention !== 'Never expire') await setRetention(v.name, v.retention);
            notify.success(`Successfully created log group ${v.name}`);
            reload();
          }}
        />
      )}
      {modal && modal !== 'create' && (
        <FormModal
          title="Edit retention setting"
          submitLabel="Save"
          fields={[{ key: 'retention', label: 'Expire events after', options: RETENTION, initial: retentionText(modal.retention.retentionInDays) }]}
          onDismiss={() => setModal(undefined)}
          onSubmit={async (v) => { await setRetention(modal.retention.logGroupName, v.retention); notify.success('Retention setting updated'); reload(); }}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------- Log group detail

type ModalKind =
  | 'retention' | 'deletion' | 'bearer' | 'kms' | 'metric' | 'subscription' | 'anomaly' | 'dataProtection'
  | 'indexes' | 'transformer' | 'stream' | 'tags' | 'insightRule';

/** A sub-resource tab: table with its own create/delete, refreshed together with the page. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type T = any;
function SubTable({ title, description, items, loading, columns, trackBy, onCreate, createLabel, onDelete, empty }: {
  title: string; description?: string; items?: T[]; loading: boolean; columns: { id: string; header: string; cell: (t: T) => ReactNode }[];
  trackBy: (t: T) => string; onCreate?: () => void; createLabel?: string; onDelete?: (t: T) => void; empty?: string;
}) {
  const [sel, setSel] = useState<T[]>([]);
  const current = sel[0] && items?.includes(sel[0]) ? sel[0] : undefined;
  return (
    <Table
      variant="container"
      items={items ?? []}
      loading={loading}
      loadingText="Loading"
      trackBy={trackBy}
      columnDefinitions={columns}
      selectionType={onDelete ? 'single' : undefined}
      selectedItems={current ? [current] : []}
      onSelectionChange={({ detail }) => setSel(detail.selectedItems)}
      header={
        <Header
          variant="h2"
          counter={items ? `(${items.length})` : undefined}
          description={description}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              {onDelete && <Button disabled={!current} onClick={() => current && onDelete(current)}>Delete</Button>}
              {onCreate && <Button variant="primary" onClick={onCreate}>{createLabel}</Button>}
            </SpaceBetween>
          }
        >
          {title}
        </Header>
      }
      empty={<Box textAlign="center" color="inherit"><SpaceBetween size="xs"><b>{empty ?? `No ${title.toLowerCase()}`}</b>{onCreate && <Button onClick={onCreate}>{createLabel}</Button>}</SpaceBetween></Box>}
    />
  );
}

function TagsModal({ tags, onDismiss, onSave }: { tags: Record<string, string>; onDismiss(): void; onSave(next: Record<string, string>): Promise<void> }) {
  const [rows, setRows] = useState(Object.entries(tags).map(([key, value]) => ({ key, value })));
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      visible
      size="large"
      header="Manage tags"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={busy} onClick={async () => {
              setBusy(true);
              try { await onSave(Object.fromEntries(rows.filter((r) => r.key.trim()).map((r) => [r.key.trim(), r.value]))); onDismiss(); } finally { setBusy(false); }
            }}>Save changes</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <AttributeEditor
        items={rows}
        addButtonText="Add new tag"
        removeButtonText="Remove"
        empty="No tags associated with the resource."
        onAddButtonClick={() => setRows([...rows, { key: '', value: '' }])}
        onRemoveButtonClick={({ detail }) => setRows(rows.filter((_, i) => i !== detail.itemIndex))}
        definition={[
          { label: 'Key', control: (item, i) => <Input value={item.key} placeholder="Enter key" onChange={({ detail }) => setRows(rows.map((r, j) => (j === i ? { ...r, key: detail.value } : r)))} /> },
          { label: 'Value - optional', control: (item, i) => <Input value={item.value} placeholder="Enter value" onChange={({ detail }) => setRows(rows.map((r, j) => (j === i ? { ...r, value: detail.value } : r)))} /> },
        ]}
      />
    </Modal>
  );
}

export function LogGroup() {
  const group = useParams().group!;
  const navigate = useNavigate();
  const notify = useNotify();
  const confirmDelete = useConfirmDelete();
  const [params, setParams] = useSearchParams();
  const [modal, setModal] = useState<ModalKind>();
  const [streamFilter, setStreamFilter] = useState('');
  const [selectedStreams, setSelectedStreams] = useState<Stream[]>([]);

  const info = useAsync(async () => {
    const r = await call(LOGS, 'DescribeLogGroups', { logGroupNamePrefix: group });
    const g = ((r.logGroups ?? []) as Group[]).find((x) => x.logGroupName === group);
    if (!g) throw Object.assign(new Error(`Log group ${group} does not exist`), { name: 'ResourceNotFoundException' });
    return g;
  }, [group]);
  const g = info.data;
  const arn = g?.logGroupArn ?? g?.arn?.replace(/:\*$/, '');

  // Sub-resources; each is independent so one unsupported call doesn't hide the rest.
  const streams = useAsync(() => collectPages(input => call(LOGS, 'DescribeLogStreams', input), { logGroupName: group, orderBy: 'LastEventTime', descending: true }, r => (r.logStreams ?? []) as Stream[]), [group]);
  const metricFilters = useAsync(() => call(LOGS, 'DescribeMetricFilters', { logGroupName: group }).then((r) => r.metricFilters ?? []), [group]);
  const subscriptions = useAsync(() => call(LOGS, 'DescribeSubscriptionFilters', { logGroupName: group }).then((r) => r.subscriptionFilters ?? []), [group]);
  const tags = useAsync(async () => (arn ? (await call(LOGS, 'ListTagsForResource', { resourceArn: arn })).tags ?? {} : {}) as Record<string, string>, [arn]);
  const dataProtection = useAsync(() => call(LOGS, 'GetDataProtectionPolicy', { logGroupIdentifier: group }), [group]);
  const anomaly = useAsync(async () => (arn ? (await call(LOGS, 'ListLogAnomalyDetectors', { filterLogGroupArn: arn })).anomalyDetectors ?? [] : []), [arn]);
  const indexPolicy = useAsync(() => call(LOGS, 'DescribeIndexPolicies', { logGroupIdentifiers: [group] }).then((r) => r.indexPolicies?.[0]), [group]);
  const fieldIndexes = useAsync(() => call(LOGS, 'DescribeFieldIndexes', { logGroupIdentifiers: [group] }).then((r) => r.fieldIndexes ?? []), [group]);
  const transformer = useAsync(() => call(LOGS, 'GetTransformer', { logGroupIdentifier: group }).then((r) => r.transformerConfig ?? []), [group]);
  const insightRules = useAsync(() => call('cloudwatch', 'DescribeInsightRules').then((r) =>
    (r.InsightRules ?? []).filter((x: { Definition?: string }) => x.Definition?.includes(group))), [group]);
  const kmsKeys = useAsync(() => call('kms', 'ListAliases').then((r) => r.Aliases ?? []), []);

  const reloadAll = () => [info, streams, metricFilters, subscriptions, tags, dataProtection, anomaly, indexPolicy, fieldIndexes, transformer, insightRules].forEach((x) => x.reload());
  const done = (msg: string, ...what: { reload(): void }[]) => { notify.success(msg); (what.length ? what : [info]).forEach((x) => x.reload()); };

  const policyFields: string[] = (() => { try { return JSON.parse(indexPolicy.data?.policyDocument ?? '{}').Fields ?? []; } catch { return []; } })();
  const configure = (kind: ModalKind) => <Link onFollow={() => setModal(kind)}>Configure</Link>;
  const tab = params.get('tab') ?? 'streams';

  const actions: ButtonDropdownProps.Items = [
    { id: 'retention', text: 'Edit retention setting' },
    { id: 'deletion', text: 'Edit deletion protection' },
    { id: 'bearer', text: 'Edit bearer token authentication' },
    { id: 'kms', text: g?.kmsKeyId ? 'Disassociate KMS key' : 'Associate KMS key' },
    {
      id: 'create', text: 'Create', items: [
        { id: 'metric', text: 'Create metric filter' },
        { id: 'subscription', text: 'Create subscription filter' },
        { id: 'anomaly', text: 'Create anomaly detector' },
        { id: 'insightRule', text: 'Create Contributor Insights rule' },
      ],
    },
    {
      id: 'configure', text: 'Configure', items: [
        { id: 'dataProtection', text: 'Data protection policy' },
        { id: 'indexes', text: 'Field indexes' },
        { id: 'transformer', text: 'Transformer' },
        { id: 'tags', text: 'Manage tags' },
      ],
    },
    { id: 'delete', text: 'Delete log group' },
  ];

  const onAction = async (id: string) => {
    if (id === 'kms' && g?.kmsKeyId) {
      if (await notify.run(() => call(LOGS, 'DisassociateKmsKey', { logGroupName: group }), 'KMS key disassociated')) info.reload();
    } else if (id === 'delete') {
      if (await confirmDelete({ type: 'log group', name: group, warning: g?.deletionProtectionEnabled ? 'Deletion protection is on: turn it off first.' : 'All log streams and log events in the log group are deleted.' })
        && await notify.run(() => call(LOGS, 'DeleteLogGroup', { logGroupName: group }), `Successfully deleted log group ${group}`)) navigate('/logs');
    } else {
      setModal(id as ModalKind);
    }
  };

  const deleteStreams = async () => {
    const names = selectedStreams.map((s) => s.logStreamName);
    if (!names.length || !await confirmDelete({ type: names.length > 1 ? `${names.length} log streams` : 'log stream', name: names.join(', ') })) return;
    for (const n of names) await notify.run(() => call(LOGS, 'DeleteLogStream', { logGroupName: group, logStreamName: n }), `Deleted log stream ${n}`);
    setSelectedStreams([]);
    streams.reload();
  };

  const visibleStreams = (streams.data ?? []).filter((s) => s.logStreamName.toLowerCase().includes(streamFilter.toLowerCase()));

  if (info.error) {
    return <ContentLayout header={<Header variant="h1">{group}</Header>}><Container><StatusIndicator type="error">{(info.error as Error).message}</StatusIndicator></Container></ContentLayout>;
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <ButtonDropdown items={actions} onItemClick={({ detail }) => onAction(detail.id)} expandableGroups>Actions</ButtonDropdown>
              <Button onClick={() => navigate(`/logs-insights?${new URLSearchParams({ group })}`)}>View in Logs Insights</Button>
              <Button onClick={() => navigate(eventsHref(group, undefined, true))}>Start tailing</Button>
              <Button variant="primary" onClick={() => navigate(eventsHref(group))}>Search log group</Button>
            </SpaceBetween>
          }
        >
          {group}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <ExpandableSection variant="container" defaultExpanded headerText="Log group details" headerActions={<Button iconName="refresh" variant="icon" ariaLabel="Refresh" onClick={reloadAll} />}>
          {!g ? <StatusIndicator type="loading">Loading</StatusIndicator> : (
            <KeyValuePairs
              columns={3}
              items={[
                {
                  type: 'group',
                  items: [
                    { label: 'Log class', value: g.logGroupClass === 'INFREQUENT_ACCESS' ? 'Infrequent Access' : 'Standard' },
                    { label: 'ARN', value: arn ? <CopyToClipboard variant="inline" textToCopy={g.arn ?? arn} copySuccessText="ARN copied" copyErrorText="ARN failed to copy" /> : '-' },
                    { label: 'Creation time', value: <span title={time(g.creationTime)}>{relative(g.creationTime)}</span> },
                    { label: 'Retention', value: <SpaceBetween direction="horizontal" size="xs"><span>{retentionText(g.retentionInDays)}</span><Link onFollow={() => setModal('retention')}>Edit</Link></SpaceBetween> },
                    { label: 'Stored bytes', value: bytes(g.storedBytes) },
                  ],
                },
                {
                  type: 'group',
                  items: [
                    { label: 'Metric filters', value: <Link onFollow={() => setParams({ tab: 'metric-filters' })}>{String(g.metricFilterCount ?? metricFilters.data?.length ?? 0)}</Link> },
                    { label: 'Subscription filters', value: <Link onFollow={() => setParams({ tab: 'subscription-filters' })}>{String(subscriptions.data?.length ?? 0)}</Link> },
                    { label: 'Contributor Insights rules', value: insightRules.data?.length ? String(insightRules.data.length) : '-' },
                    { label: 'KMS key ID', value: g.kmsKeyId ?? <Link onFollow={() => setModal('kms')}>Associate</Link> },
                    { label: 'Deletion protection', value: <SpaceBetween direction="horizontal" size="xs"><OnOff on={g.deletionProtectionEnabled} /><Link onFollow={() => setModal('deletion')}>Edit</Link></SpaceBetween> },
                    { label: 'Data protection', value: g.dataProtectionStatus ? <StatusIndicator type={g.dataProtectionStatus === 'ACTIVATED' ? 'success' : 'stopped'}>{g.dataProtectionStatus.toLowerCase()}</StatusIndicator> : '-' },
                  ],
                },
                {
                  type: 'group',
                  items: [
                    { label: 'Sensitive data count', value: '-' },
                    { label: 'Custom field indexes', value: policyFields.length ? <SpaceBetween direction="horizontal" size="xs"><span>{policyFields.join(', ')}</span>{configure('indexes')}</SpaceBetween> : configure('indexes') },
                    { label: 'Transformer', value: transformer.data?.length ? <SpaceBetween direction="horizontal" size="xs"><span>{transformer.data.length} processor(s)</span>{configure('transformer')}</SpaceBetween> : configure('transformer') },
                    { label: 'Anomaly detection', value: anomaly.data?.length ? <SpaceBetween direction="horizontal" size="xs"><span>{anomaly.data.length} detector(s)</span>{configure('anomaly')}</SpaceBetween> : configure('anomaly') },
                    { label: 'Bearer token authentication', value: <SpaceBetween direction="horizontal" size="xs"><OnOff on={g.bearerTokenAuthenticationEnabled} /><Link onFollow={() => setModal('bearer')}>Edit</Link></SpaceBetween> },
                  ],
                },
              ]}
            />
          )}
        </ExpandableSection>

        <Tabs
          activeTabId={tab}
          onChange={({ detail }) => setParams({ tab: detail.activeTabId })}
          tabs={[
            {
              id: 'streams', label: 'Log streams',
              content: (
                <Table
                  variant="container"
                  items={visibleStreams}
                  loading={streams.loading}
                  loadingText="Loading log streams"
                  trackBy="logStreamName"
                  selectionType="multi"
                  selectedItems={selectedStreams}
                  onSelectionChange={({ detail }) => setSelectedStreams(detail.selectedItems)}
                  columnDefinitions={[
                    { id: 'name', header: 'Log stream', cell: (s) => <Link href={eventsHref(group, s.logStreamName)} onFollow={(e) => { e.preventDefault(); navigate(eventsHref(group, s.logStreamName)); }}>{s.logStreamName}</Link> },
                    { id: 'last', header: 'Last event time', cell: (s) => time(s.lastEventTimestamp) },
                    { id: 'created', header: 'Creation time', cell: (s) => time(s.creationTime) },
                  ]}
                  filter={<Input type="search" value={streamFilter} onChange={({ detail }) => setStreamFilter(detail.value)} placeholder="Filter log streams or try prefix search" ariaLabel="Filter log streams" />}
                  header={
                    <Header
                      variant="h2"
                      counter={streams.data ? (selectedStreams.length ? `(${selectedStreams.length}/${streams.data.length})` : `(${streams.data.length})`) : undefined}
                      description="The initial list shows the newest streams first."
                      actions={
                        <SpaceBetween direction="horizontal" size="xs">
                          <Button iconName="refresh" ariaLabel="Refresh log streams" onClick={streams.reload} />
                          <Button disabled={!selectedStreams.length} onClick={deleteStreams}>Delete</Button>
                          <Button onClick={() => setModal('stream')}>Create log stream</Button>
                          <Button onClick={() => navigate(eventsHref(group))}>Search all log streams</Button>
                        </SpaceBetween>
                      }
                    >
                      Log streams
                    </Header>
                  }
                  empty={<Box textAlign="center" color="inherit"><b>No log streams</b><Box color="inherit">This log group has no log streams.</Box></Box>}
                />
              ),
            },
            {
              id: 'tags', label: 'Tags',
              content: (
                <Table
                  variant="container"
                  items={Object.entries(tags.data ?? {}).map(([key, value]) => ({ key, value }))}
                  loading={tags.loading}
                  columnDefinitions={[{ id: 'k', header: 'Key', cell: (t) => t.key }, { id: 'v', header: 'Value', cell: (t) => t.value || '-' }]}
                  header={<Header variant="h2" counter={`(${Object.keys(tags.data ?? {}).length})`} actions={<Button onClick={() => setModal('tags')}>Manage tags</Button>}>Tags</Header>}
                  empty={<Box textAlign="center" color="inherit"><SpaceBetween size="xs"><b>No tags</b><Button onClick={() => setModal('tags')}>Manage tags</Button></SpaceBetween></Box>}
                />
              ),
            },
            {
              id: 'data-protection', label: 'Data protection',
              content: (
                <Container header={
                  <Header variant="h2" description="Choose which values to flag or hide in this group."
                    actions={
                      <SpaceBetween direction="horizontal" size="xs">
                        {dataProtection.data?.policyDocument && <Button onClick={async () => {
                          if (await confirmDelete({ type: 'data protection policy', name: group }) && await notify.run(() => call(LOGS, 'DeleteDataProtectionPolicy', { logGroupIdentifier: group }), 'Data protection policy deleted')) { dataProtection.reload(); info.reload(); }
                        }}>Delete policy</Button>}
                        <Button variant="primary" onClick={() => setModal('dataProtection')}>{dataProtection.data?.policyDocument ? 'Edit policy' : 'Create policy'}</Button>
                      </SpaceBetween>
                    }>Data protection policy</Header>
                }>
                  {dataProtection.data?.policyDocument ? <Json value={dataProtection.data.policyDocument} /> : <Box color="text-status-inactive">No data protection policy is configured for this log group.</Box>}
                </Container>
              ),
            },
            {
              id: 'anomaly-detection', label: 'Anomaly detection',
              content: (
                <SubTable
                  title="Anomaly detectors"
                  description="Review detectors configured for this group."
                  items={anomaly.data}
                  loading={anomaly.loading}
                  trackBy={(d: { anomalyDetectorArn: string }) => d.anomalyDetectorArn}
                  columns={[
                    { id: 'name', header: 'Detector name', cell: (d: { detectorName?: string }) => d.detectorName ?? '-' },
                    { id: 'status', header: 'Status', cell: (d: { anomalyDetectorStatus?: string }) => <StatusIndicator type={d.anomalyDetectorStatus === 'ANALYZING' ? 'success' : 'in-progress'}>{d.anomalyDetectorStatus}</StatusIndicator> },
                    { id: 'freq', header: 'Evaluation frequency', cell: (d: { evaluationFrequency?: string }) => d.evaluationFrequency ?? '-' },
                    { id: 'created', header: 'Creation time', cell: (d: { creationTimeStamp?: number }) => time(d.creationTimeStamp) },
                  ]}
                  createLabel="Create anomaly detector"
                  onCreate={() => setModal('anomaly')}
                  onDelete={async (d: { anomalyDetectorArn: string; detectorName?: string }) => {
                    if (await confirmDelete({ type: 'anomaly detector', name: d.detectorName ?? d.anomalyDetectorArn }) && await notify.run(() => call(LOGS, 'DeleteLogAnomalyDetector', { anomalyDetectorArn: d.anomalyDetectorArn }), 'Anomaly detector deleted')) anomaly.reload();
                  }}
                />
              ),
            },
            {
              id: 'metric-filters', label: 'Metric filters',
              content: (
                <SubTable
                  title="Metric filters"
                  description="Choose the events that contribute to a metric."
                  items={metricFilters.data}
                  loading={metricFilters.loading}
                  trackBy={(f: { filterName: string }) => f.filterName}
                  columns={[
                    { id: 'name', header: 'Filter name', cell: (f: { filterName: string }) => f.filterName },
                    { id: 'pattern', header: 'Filter pattern', cell: (f: { filterPattern?: string }) => f.filterPattern || '""' },
                    { id: 'metric', header: 'Metric', cell: (f: { metricTransformations?: { metricNamespace: string; metricName: string; metricValue: string }[] }) => f.metricTransformations?.map((m) => `${m.metricNamespace} / ${m.metricName} = ${m.metricValue}`).join(', ') ?? '-' },
                    { id: 'created', header: 'Creation time', cell: (f: { creationTime?: number }) => time(f.creationTime) },
                  ]}
                  createLabel="Create metric filter"
                  onCreate={() => setModal('metric')}
                  onDelete={async (f: { filterName: string }) => {
                    if (await confirmDelete({ type: 'metric filter', name: f.filterName }) && await notify.run(() => call(LOGS, 'DeleteMetricFilter', { logGroupName: group, filterName: f.filterName }), 'Metric filter deleted')) { metricFilters.reload(); info.reload(); }
                  }}
                />
              ),
            },
            {
              id: 'subscription-filters', label: 'Subscription filters',
              content: (
                <SubTable
                  title="Subscription filters"
                  description="Check which destinations receive events from this group."
                  items={subscriptions.data}
                  loading={subscriptions.loading}
                  trackBy={(f: { filterName: string }) => f.filterName}
                  columns={[
                    { id: 'name', header: 'Filter name', cell: (f: { filterName: string }) => f.filterName },
                    { id: 'pattern', header: 'Filter pattern', cell: (f: { filterPattern?: string }) => f.filterPattern || '""' },
                    { id: 'dest', header: 'Destination ARN', cell: (f: { destinationArn?: string }) => f.destinationArn ?? '-' },
                    { id: 'dist', header: 'Distribution', cell: (f: { distribution?: string }) => f.distribution ?? '-' },
                  ]}
                  createLabel="Create subscription filter"
                  onCreate={() => setModal('subscription')}
                  onDelete={async (f: { filterName: string }) => {
                    if (await confirmDelete({ type: 'subscription filter', name: f.filterName }) && await notify.run(() => call(LOGS, 'DeleteSubscriptionFilter', { logGroupName: group, filterName: f.filterName }), 'Subscription filter deleted')) subscriptions.reload();
                  }}
                />
              ),
            },
            {
              id: 'contributor-insights', label: 'Contributor Insights',
              content: (
                <SubTable
                  title="Contributor Insights rules"
                  description="Review the rules that summarize events in this group."
                  items={insightRules.data}
                  loading={insightRules.loading}
                  trackBy={(r: { Name: string }) => r.Name}
                  columns={[
                    { id: 'name', header: 'Rule name', cell: (r: { Name: string }) => r.Name },
                    { id: 'state', header: 'State', cell: (r: { State?: string }) => <StatusIndicator type={r.State === 'ENABLED' ? 'success' : 'stopped'}>{r.State}</StatusIndicator> },
                    { id: 'schema', header: 'Schema', cell: (r: { Schema?: string }) => r.Schema ?? '-' },
                  ]}
                  createLabel="Create rule"
                  onCreate={() => setModal('insightRule')}
                  onDelete={async (r: { Name: string }) => {
                    if (await confirmDelete({ type: 'Contributor Insights rule', name: r.Name }) && await notify.run(() => call('cloudwatch', 'DeleteInsightRules', { RuleNames: [r.Name] }), 'Rule deleted')) insightRules.reload();
                  }}
                />
              ),
            },
            {
              id: 'field-indexes', label: 'Field indexes',
              content: (
                <SpaceBetween size="l">
                  <Container header={
                    <Header variant="h2" description="Select the fields to index for later queries."
                      actions={
                        <SpaceBetween direction="horizontal" size="xs">
                          {indexPolicy.data && <Button onClick={async () => {
                            if (await confirmDelete({ type: 'index policy', name: group }) && await notify.run(() => call(LOGS, 'DeleteIndexPolicy', { logGroupIdentifier: group }), 'Index policy deleted')) indexPolicy.reload();
                          }}>Delete index policy</Button>}
                          <Button variant="primary" onClick={() => setModal('indexes')}>Configure field indexes</Button>
                        </SpaceBetween>
                      }>Index policy</Header>
                  }>
                    {policyFields.length ? <KeyValuePairs columns={3} items={[
                      { label: 'Indexed fields', value: policyFields.join(', ') },
                      { label: 'Source', value: indexPolicy.data?.source ?? '-' },
                      { label: 'Last updated', value: time(indexPolicy.data?.lastUpdateTime) },
                    ]} /> : <Box color="text-status-inactive">No custom field indexes are configured.</Box>}
                  </Container>
                  <SubTable
                    title="Field indexes"
                    items={fieldIndexes.data}
                    loading={fieldIndexes.loading}
                    trackBy={(f: { fieldIndexName: string }) => f.fieldIndexName}
                    columns={[
                      { id: 'name', header: 'Field', cell: (f: { fieldIndexName: string }) => f.fieldIndexName },
                      { id: 'first', header: 'First event time', cell: (f: { firstEventTime?: number }) => time(f.firstEventTime) },
                      { id: 'last', header: 'Last scan time', cell: (f: { lastScanTime?: number }) => time(f.lastScanTime) },
                    ]}
                    empty="No indexed fields found yet"
                  />
                </SpaceBetween>
              ),
            },
            {
              id: 'transformer', label: 'Transformer',
              content: (
                <Container header={
                  <Header variant="h2" description="Define how to process incoming records."
                    actions={
                      <SpaceBetween direction="horizontal" size="xs">
                        {!!transformer.data?.length && <Button onClick={async () => {
                          if (await confirmDelete({ type: 'transformer', name: group }) && await notify.run(() => call(LOGS, 'DeleteTransformer', { logGroupIdentifier: group }), 'Transformer deleted')) transformer.reload();
                        }}>Delete transformer</Button>}
                        <Button variant="primary" onClick={() => setModal('transformer')}>{transformer.data?.length ? 'Edit transformer' : 'Create transformer'}</Button>
                      </SpaceBetween>
                    }>Transformer</Header>
                }>
                  {transformer.data?.length ? <Json value={transformer.data} /> : <Box color="text-status-inactive">No transformer is configured for this log group.</Box>}
                </Container>
              ),
            },
          ]}
        />
      </SpaceBetween>

      <LogGroupModals
        kind={modal}
        group={group}
        arn={arn}
        g={g}
        kmsAliases={kmsKeys.data ?? []}
        tags={tags.data ?? {}}
        dataProtectionDoc={dataProtection.data?.policyDocument}
        policyFields={policyFields}
        transformerConfig={transformer.data}
        onDismiss={() => setModal(undefined)}
        onDone={(msg, kind) => {
          const map: Partial<Record<ModalKind, { reload(): void }[]>> = {
            metric: [metricFilters, info], subscription: [subscriptions], anomaly: [anomaly], dataProtection: [dataProtection, info],
            indexes: [indexPolicy, fieldIndexes], transformer: [transformer], stream: [streams], tags: [tags], insightRule: [insightRules],
          };
          done(msg, ...(map[kind] ?? [info]));
        }}
      />
    </ContentLayout>
  );
}

const SAMPLE_DATA_PROTECTION = {
  Name: 'data-protection-policy',
  Version: '2021-06-01',
  Statement: [
    { Sid: 'audit-policy', DataIdentifier: ['arn:aws:dataprotection::aws:data-identifier/EmailAddress'], Operation: { Audit: { FindingsDestination: {} } } },
    { Sid: 'redact-policy', DataIdentifier: ['arn:aws:dataprotection::aws:data-identifier/EmailAddress'], Operation: { Deidentify: { MaskConfig: {} } } },
  ],
};

function LogGroupModals({ kind, group, arn, g, kmsAliases, tags, dataProtectionDoc, policyFields, transformerConfig, onDismiss, onDone }: {
  kind?: ModalKind; group: string; arn?: string; g?: Group; kmsAliases: { AliasName?: string; TargetKeyId?: string }[]; tags: Record<string, string>;
  dataProtectionDoc?: string; policyFields: string[]; transformerConfig?: unknown[]; onDismiss(): void; onDone(msg: string, kind: ModalKind): void;
}) {
  if (!kind) return null;
  const form = (title: string, fields: Field[], submit: (v: Record<string, string>) => Promise<unknown>, msg: string, submitLabel = 'Save changes') => (
    <FormModal title={title} fields={fields} submitLabel={submitLabel} onDismiss={onDismiss} onSubmit={async (v) => { await submit(v); onDone(msg, kind); }} />
  );

  switch (kind) {
    case 'retention':
      return form('Edit retention setting', [{ key: 'r', label: 'Expire events after', options: RETENTION, initial: retentionText(g?.retentionInDays) }],
        (v) => setRetention(group, v.r), 'Retention setting updated');
    case 'deletion':
      return form('Edit deletion protection', [{ key: 'on', label: 'Deletion protection', options: ['Off', 'On'], initial: g?.deletionProtectionEnabled ? 'On' : 'Off', description: 'When on, the log group cannot be deleted until protection is turned off.' }],
        (v) => call(LOGS, 'PutLogGroupDeletionProtection', { logGroupIdentifier: group, deletionProtectionEnabled: v.on === 'On' }), 'Deletion protection updated');
    case 'bearer':
      return form('Edit bearer token authentication', [{ key: 'on', label: 'Bearer token authentication', options: ['Off', 'On'], initial: g?.bearerTokenAuthenticationEnabled ? 'On' : 'Off', description: 'Allow log ingestion over HTTP with bearer tokens.' }],
        (v) => call(LOGS, 'PutBearerTokenAuthentication', { logGroupIdentifier: group, bearerTokenAuthenticationEnabled: v.on === 'On' }), 'Bearer token authentication updated');
    case 'kms': {
      const options = kmsAliases.filter((a) => a.TargetKeyId).map((a) => `${a.AliasName} (${a.TargetKeyId})`);
      return form('Associate KMS key', [
        options.length
          ? { key: 'key', label: 'KMS key', options, description: 'Keys with an alias in this region.' }
          : { key: 'key', label: 'KMS key ARN', description: 'No KMS aliases found. Create a key in Key Management Service, then paste its ARN.' },
      ], (v) => {
        const id = v.key.match(/\(([^)]+)\)$/)?.[1] ?? v.key;
        const keyArn = id.startsWith('arn:') ? id : `${arn?.split(':log-group:')[0].replace(':logs:', ':kms:')}:key/${id}`;
        return call(LOGS, 'AssociateKmsKey', { logGroupName: group, kmsKeyId: keyArn });
      }, 'KMS key associated', 'Associate');
    }
    case 'metric':
      return form('Create metric filter', [
        { key: 'name', label: 'Filter name', initial: 'ErrorCount' },
        { key: 'pattern', label: 'Filter pattern', initial: 'ERROR', description: 'Leave empty to match every log event.', optional: true },
        { key: 'ns', label: 'Metric namespace', initial: 'LogMetrics' },
        { key: 'metric', label: 'Metric name', initial: 'Errors' },
        { key: 'value', label: 'Metric value', initial: '1' },
        { key: 'def', label: 'Default value', optional: true },
      ], (v) => call(LOGS, 'PutMetricFilter', {
        logGroupName: group, filterName: v.name, filterPattern: v.pattern,
        metricTransformations: [{ metricNamespace: v.ns, metricName: v.metric, metricValue: v.value, ...(v.def ? { defaultValue: Number(v.def) } : {}) }],
      }), 'Metric filter created', 'Create metric filter');
    case 'subscription':
      return form('Create subscription filter', [
        { key: 'name', label: 'Subscription filter name' },
        { key: 'dest', label: 'Destination ARN', description: 'Lambda function, Kinesis stream, Firehose stream or log destination ARN.' },
        { key: 'pattern', label: 'Filter pattern', optional: true },
        { key: 'role', label: 'IAM role ARN', optional: true, description: 'Required for Kinesis and Firehose destinations.' },
        { key: 'dist', label: 'Distribution', options: ['ByLogStream', 'Random'] },
      ], (v) => call(LOGS, 'PutSubscriptionFilter', {
        logGroupName: group, filterName: v.name, destinationArn: v.dest, filterPattern: v.pattern, roleArn: v.role || undefined, distribution: v.dist,
      }), 'Subscription filter created', 'Start streaming');
    case 'anomaly':
      return form('Create anomaly detector', [
        { key: 'name', label: 'Detector name', initial: `${group.split('/').pop()}-detector` },
        { key: 'freq', label: 'Evaluation frequency', options: ['FIVE_MIN', 'ONE_MIN', 'TEN_MIN', 'FIFTEEN_MIN', 'THIRTY_MIN', 'ONE_HOUR'] },
        { key: 'pattern', label: 'Filter pattern', optional: true },
      ], (v) => call(LOGS, 'CreateLogAnomalyDetector', { logGroupArnList: [arn], detectorName: v.name, evaluationFrequency: v.freq, filterPattern: v.pattern || undefined }),
      'Anomaly detector created', 'Create detector');
    case 'dataProtection':
      return form('Data protection policy', [{ key: 'doc', label: 'Policy document', json: true, initial: pretty(dataProtectionDoc ?? SAMPLE_DATA_PROTECTION) }],
        (v) => call(LOGS, 'PutDataProtectionPolicy', { logGroupIdentifier: group, policyDocument: JSON.stringify(JSON.parse(v.doc)) }), 'Data protection policy saved', 'Activate data protection');
    case 'indexes':
      return form('Configure field indexes', [{ key: 'fields', label: 'Fields to index', initial: policyFields.join(', ') || 'requestId, transactionId', description: 'Comma-separated field names, e.g. requestId, @logStream.' }],
        (v) => call(LOGS, 'PutIndexPolicy', { logGroupIdentifier: group, policyDocument: JSON.stringify({ Fields: v.fields.split(',').map((f) => f.trim()).filter(Boolean) }) }), 'Index policy saved');
    case 'transformer':
      return form('Configure transformer', [{
        key: 'cfg', label: 'Processors', json: true, description: 'Ordered processor list, e.g. parseJSON, addKeys, renameKeys.',
        initial: pretty(transformerConfig?.length ? transformerConfig : [{ parseJSON: {} }, { addKeys: { entries: [{ key: 'source', value: 'console' }] } }]),
      }], (v) => call(LOGS, 'PutTransformer', { logGroupIdentifier: group, transformerConfig: JSON.parse(v.cfg) }), 'Transformer saved');
    case 'stream':
      return form('Create log stream', [{ key: 'name', label: 'Log stream name' }],
        (v) => call(LOGS, 'CreateLogStream', { logGroupName: group, logStreamName: v.name }), 'Log stream created', 'Create');
    case 'insightRule':
      return form('Create Contributor Insights rule', [
        { key: 'name', label: 'Rule name', initial: 'top-contributors' },
        {
          key: 'def', label: 'Rule definition', json: true,
          initial: pretty({ Schema: { Name: 'CloudWatchLogRule', Version: 1 }, LogGroupNames: [group], LogFormat: 'JSON', Contribution: { Keys: ['$.ip'], Filters: [] }, AggregateOn: 'Count' }),
        },
      ], (v) => call('cloudwatch', 'PutInsightRule', { RuleName: v.name, RuleState: 'ENABLED', RuleDefinition: JSON.stringify(JSON.parse(v.def)) }), 'Contributor Insights rule created', 'Create rule');
    case 'tags':
      return (
        <TagsModal tags={tags} onDismiss={onDismiss} onSave={async (next) => {
          const removed = Object.keys(tags).filter((k) => !(k in next));
          if (removed.length) await call(LOGS, 'UntagResource', { resourceArn: arn, tagKeys: removed });
          if (Object.keys(next).length) await call(LOGS, 'TagResource', { resourceArn: arn, tags: next });
          onDone('Tags updated', 'tags');
        }} />
      );
  }
}

// ---------------------------------------------------------------- Log events

const RANGES: [string, string, number | undefined][] = [['5m', '5m', 5 * 60e3], ['1h', '1h', 3600e3], ['12h', '12h', 12 * 3600e3], ['1d', '1d', 86400e3], ['1w', '1w', 7 * 86400e3], ['all', 'All', undefined]];

export function LogEvents() {
  const group = useParams().group!;
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const notify = useNotify();
  const stream = params.get('stream') ?? undefined;
  const [tail, setTail] = useState(params.get('tail') === '1');
  const [pattern, setPattern] = useState('');
  const [applied, setApplied] = useState('');
  const [range, setRange] = useState(stream ? 'all' : '1d');
  const [wrap, setWrap] = useState(true);
  const [putting, setPutting] = useState(false);

  const [pages, setPages] = useState<{ tokens: string[]; startTime?: number }>({ tokens: [] });
  const events = useAsync(async () => {
    const since = RANGES.find(r => r[0] === range)?.[2];
    const startTime = pages.startTime ?? (since ? Date.now() - since : undefined);
    const request = { logGroupName: group, limit: 1000, startTime, nextToken: pages.tokens.at(-1) };
    const r = stream && !applied
      ? await call(LOGS, 'GetLogEvents', { ...request, logStreamName: stream, startFromHead: false })
      : await call(LOGS, 'FilterLogEvents', { ...request, logStreamNames: stream ? [stream] : undefined, filterPattern: applied || undefined });
    return {
      rows: ((r.events ?? []) as LogEvent[]).slice().sort((a, b) => b.timestamp - a.timestamp),
      next: logCursor(r, !!stream && !applied, pages.tokens), startTime,
    };
  }, [group, stream, applied, range, pages]);

  const { reload } = events;
  useEffect(() => {
    if (!tail) return;
    const id = setInterval(reload, 2000);
    return () => clearInterval(id);
  }, [tail, reload]);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={stream ? group : 'Search every stream in this group.'}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button iconName="refresh" ariaLabel="Refresh" onClick={reload} />
              <Button onClick={() => navigate(`/logs-insights?${new URLSearchParams({ group })}`)}>View in Logs Insights</Button>
              {stream && <Button onClick={() => setPutting(true)}>Put log event</Button>}
              <Button variant={tail ? 'normal' : 'primary'} iconName={tail ? 'pause' : 'caret-right-filled'} onClick={() => { setPages({ tokens: [] }); setTail(!tail); }}>{tail ? 'Stop tailing' : 'Start tailing'}</Button>
            </SpaceBetween>
          }
        >
          {stream ?? 'All log streams'}
        </Header>
      }
    >
      <Table
        variant="container"
        items={events.data?.rows ?? []}
        loading={events.loading && !events.data}
        loadingText="Loading log events"
        wrapLines={wrap}
        trackBy={(e) => e.eventId ?? `${e.timestamp}:${e.logStreamName}:${e.message.slice(0, 40)}`}
        columnDefinitions={[
          { id: 'ts', header: 'Timestamp', cell: (e) => <Box variant="code" fontSize="body-s">{new Date(e.timestamp).toISOString().replace('T', ' ').replace('Z', '')}</Box>, width: 220 },
          ...(!stream ? [{ id: 'stream', header: 'Log stream', cell: (e: LogEvent) => e.logStreamName ?? '-', width: 260 }] : []),
          { id: 'msg', header: 'Message', cell: (e) => <span className="log-message">{e.message.trimEnd()}</span> },
        ]}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={events.data ? `(${events.data.rows.length})` : undefined}
            description={tail ? <StatusIndicator type="in-progress">Tailing: refreshing every 2 seconds</StatusIndicator> : undefined}
            actions={<SpaceBetween direction="horizontal" size="s" alignItems="center">
              <Toggle checked={wrap} onChange={({ detail }) => setWrap(detail.checked)}>Wrap lines</Toggle>
              <Button disabled={events.loading || !pages.tokens.length} onClick={() => setPages({ ...pages, tokens: pages.tokens.slice(0, -1) })}>Previous page</Button>
              <span>Page {pages.tokens.length + 1}</span>
              <Button disabled={events.loading || tail || !events.data?.next} onClick={() => {
                const next = events.data?.next;
                if (next) setPages({ tokens: [...pages.tokens, next], startTime: events.data?.startTime });
              }}>Next page</Button>
            </SpaceBetween>}
          >
            Log events
          </Header>
        }
        filter={
          <SpaceBetween direction="horizontal" size="s" alignItems="center">
            <form onSubmit={(e) => { e.preventDefault(); setPages({ tokens: [] }); setApplied(pattern); }} style={{ width: 'min(420px, 75vw)' }}>
              <Input type="search" value={pattern} onChange={({ detail }) => { setPattern(detail.value); if (!detail.value) { setPages({ tokens: [] }); setApplied(''); } }} placeholder="Filter events - press enter to search" ariaLabel="Filter pattern" />
            </form>
            <SegmentedControl selectedId={range} onChange={({ detail }) => { setPages({ tokens: [] }); setRange(detail.selectedId); }} options={RANGES.map(([id, text]) => ({ id, text }))} label="Time range" />
          </SpaceBetween>
        }
        empty={<Box textAlign="center" color="inherit"><b>No events found</b><Box color="inherit">No events match the filter in the selected time range.</Box></Box>}
      />
      {putting && stream && (
        <FormModal
          title="Put log event"
          submitLabel="Put event"
          fields={[{ key: 'msg', label: 'Message', multiline: true, initial: JSON.stringify({ level: 'INFO', message: 'Hello from the console' }) }]}
          onDismiss={() => setPutting(false)}
          onSubmit={async (v) => {
            await call(LOGS, 'PutLogEvents', { logGroupName: group, logStreamName: stream, logEvents: [{ timestamp: Date.now(), message: v.msg }] });
            notify.success('Log event added');
            reload();
          }}
        />
      )}
    </ContentLayout>
  );
}

// ---------------------------------------------------------------- Logs Insights

const DEFAULT_QUERY = 'fields @timestamp, @message, @logStream, @log\n| sort @timestamp desc\n| limit 1000';
type ResultRow = { field: string; value: string }[];

export function LogsInsights() {
  const [params] = useSearchParams();
  const notify = useNotify();
  const groupsList = useAsync(() => collectPages(input => call(LOGS, 'DescribeLogGroups', input), {}, r => ((r.logGroups ?? []) as Group[]).map(g => g.logGroupName)), []);
  const [selected, setSelected] = useState<string[]>(params.getAll('group'));
  const [query, setQuery] = useState(DEFAULT_QUERY);
  const [range, setRange] = useState('1h');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ status: string; rows: ResultRow[]; stats?: { recordsMatched?: number; recordsScanned?: number; bytesScanned?: number } }>();

  const run = async () => {
    if (!selected.length) return notify.error({ name: 'No log groups selected', message: 'Select up to 50 log groups to query.' });
    setRunning(true);
    setResult(undefined);
    try {
      const since = RANGES.find((r) => r[0] === range)?.[2] ?? 365 * 86400e3 * 10;
      const end = Math.floor(Date.now() / 1000);
      const { queryId } = await call(LOGS, 'StartQuery', { logGroupNames: selected, startTime: end - Math.floor(since / 1000), endTime: end, queryString: query });
      for (let i = 0; i < 60; i++) {
        const r = await call(LOGS, 'GetQueryResults', { queryId });
        setResult({ status: r.status, rows: r.results ?? [], stats: r.statistics });
        if (!['Scheduled', 'Running'].includes(r.status)) break;
        await new Promise((res) => setTimeout(res, 1000));
      }
    } catch (e) {
      notify.error(e);
    } finally {
      setRunning(false);
    }
  };

  const fields = [...new Set((result?.rows ?? []).flatMap((r) => r.map((c) => c.field)).filter((f) => f !== '@ptr'))];

  return (
    <ContentLayout header={<Header variant="h1" description="Select local log groups and a time range, then run a query.">Logs Insights</Header>}>
      <SpaceBetween size="l">
        <Container header={
          <Header variant="h2" actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => setQuery(DEFAULT_QUERY)}>Reset</Button>
              <Button variant="primary" loading={running} onClick={run}>Run query</Button>
            </SpaceBetween>
          }>Query</Header>
        }>
          <SpaceBetween size="m">
            <SpaceBetween direction="horizontal" size="m" alignItems="end">
              <FormField label="Log groups" stretch>
                <div style={{ minWidth: 480 }}>
                  <Multiselect
                    selectedOptions={selected.map((value) => ({ value, label: value }))}
                    options={(groupsList.data ?? []).map((value) => ({ value, label: value }))}
                    onChange={({ detail }) => setSelected(detail.selectedOptions.map((o) => o.value!))}
                    placeholder="Select log groups"
                    filteringType="auto"
                    statusType={groupsList.loading ? 'loading' : 'finished'}
                    tokenLimit={3}
                  />
                </div>
              </FormField>
              <FormField label="Time range">
                <SegmentedControl selectedId={range} onChange={({ detail }) => setRange(detail.selectedId)} options={RANGES.map(([id, text]) => ({ id, text }))} />
              </FormField>
            </SpaceBetween>
            <div className="mono"><Textarea value={query} onChange={({ detail }) => setQuery(detail.value)} rows={6} spellcheck={false} ariaLabel="Query" /></div>
          </SpaceBetween>
        </Container>
        {result && (
          <Table
            variant="container"
            wrapLines
            items={result.rows}
            columnDefinitions={fields.map((f) => ({ id: f, header: f, cell: (row: ResultRow) => row.find((c) => c.field === f)?.value ?? '' }))}
            header={
              <Header
                variant="h2"
                counter={`(${result.rows.length})`}
                description={result.stats && `${result.stats.recordsMatched ?? 0} records matched, ${result.stats.recordsScanned ?? 0} records scanned, ${bytes(result.stats.bytesScanned)} scanned`}
                actions={<StatusIndicator type={result.status === 'Complete' ? 'success' : ['Scheduled', 'Running'].includes(result.status) ? 'in-progress' : 'error'}>{result.status}</StatusIndicator>}
              >
                Logs
              </Header>
            }
            empty={<Box textAlign="center" color="inherit"><b>No results</b><Box color="inherit">Adjust the query or time range.</Box></Box>}
          />
        )}
      </SpaceBetween>
    </ContentLayout>
  );
}
