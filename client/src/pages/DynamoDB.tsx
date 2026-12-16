import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Modal from '@cloudscape-design/components/modal';
import Textarea from '@cloudscape-design/components/textarea';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import ResourceTable from '../components/ResourceTable';
import FormModal from '../components/FormModal';
import { Details, Json } from '../components/Display';
import { call, isNotImplemented, useAsync } from '../api';
import { useConfirmDelete, useNotify } from '../context';

import {
  cellText, filterOps, itemKey, parseItem, plainJson, readPage, readRequest, sortOps, writeRequest,
  type Item, type DataSource, type Filter,
} from '../dynamoItems';

interface KeyDef { AttributeName: string; KeyType: 'HASH' | 'RANGE' }
interface AttrDef { AttributeName: string; AttributeType: 'S' | 'N' | 'B' }

export function DynamoTables() {
  const navigate = useNavigate();
  const notify = useNotify();
  const confirmDelete = useConfirmDelete();
  const [creating, setCreating] = useState(false);
  const { data, loading, reload } = useAsync(async () => {
    const names = new Set<string>();
    let cursor: string | undefined;
    do {
      const result = await call('dynamodb', 'ListTables', cursor ? { ExclusiveStartTableName: cursor } : {});
      for (const name of result.TableNames ?? []) names.add(name);
      if (cursor && cursor === result.LastEvaluatedTableName) throw new Error('ListTables repeated a page.');
      cursor = result.LastEvaluatedTableName;
    } while (cursor);
    return Array.from(names, name => ({ name }));
  }, []);

  return (
    <>
      <ResourceTable<{ name: string }>
        title="Tables"
        items={data}
        loading={loading}
        trackBy="name"
        onReload={reload}
        columns={[{ id: 'name', header: 'Name', sortingField: 'name', cell: (t) => <Link href={`/dynamodb/tables/${t.name}`} onFollow={(e) => { e.preventDefault(); navigate(`/dynamodb/tables/${t.name}`); }}>{t.name}</Link> }]}
        actions={(sel) => (
          <>
            <Button disabled={!sel} onClick={async () => {
              if (sel && await confirmDelete({ type: 'table', name: sel.name }) && await notify.run(() => call('dynamodb', 'DeleteTable', { TableName: sel.name }), `Successfully deleted table ${sel.name}`)) reload();
            }}>Delete</Button>
            <Button variant="primary" onClick={() => setCreating(true)}>Create table</Button>
          </>
        )}
      />
      {creating && (
        <FormModal
          title="Create table"
          fields={[
            { key: 'name', label: 'Table name' },
            { key: 'pk', label: 'Partition key' },
            { key: 'pkType', label: 'Partition key type', options: ['S', 'N', 'B'] },
            { key: 'sk', label: 'Sort key', optional: true },
            { key: 'skType', label: 'Sort key type', options: ['S', 'N', 'B'] },
          ]}
          onDismiss={() => setCreating(false)}
          onSubmit={async (v) => {
            const keys = [{ name: v.pk, type: v.pkType, kind: 'HASH' }, ...(v.sk ? [{ name: v.sk, type: v.skType, kind: 'RANGE' }] : [])];
            await call('dynamodb', 'CreateTable', {
              TableName: v.name,
              BillingMode: 'PAY_PER_REQUEST',
              AttributeDefinitions: keys.map((k) => ({ AttributeName: k.name, AttributeType: k.type })),
              KeySchema: keys.map((k) => ({ AttributeName: k.name, KeyType: k.kind })),
            });
            notify.success(`Created ${v.name}`);
            reload();
          }}
        />
      )}
    </>
  );
}

interface Index { IndexName: string; KeySchema: KeyDef[] }
interface Description extends Record<string, unknown> {
  KeySchema: KeyDef[];
  AttributeDefinitions: AttrDef[];
  GlobalSecondaryIndexes?: Index[];
  LocalSecondaryIndexes?: Index[];
}

export function DynamoTable() {
  const table = useParams().table!;
  return <TableDetail key={table} table={table} />;
}

function TableDetail({ table }: { table: string }) {
  const desc = useAsync(() => call<{ Table: Description }>('dynamodb', 'DescribeTable', { TableName: table }).then(r => r.Table), [table]);
  const [run, setRun] = useState({ id: 0, request: undefined as ReturnType<typeof readRequest> | undefined });
  const description = desc.data;
  if (!description) return desc.loading ? <Details data={undefined} /> :
    <Alert type="error" action={<Button onClick={desc.reload}>Retry</Button>}>Could not load {table}.</Alert>;

  const types = Object.fromEntries(description.AttributeDefinitions.map(a => [a.AttributeName, a.AttributeType]));
  const source = (schema: KeyDef[], index?: string): DataSource => {
    const keys = schema.map(k => ({ name: k.AttributeName, type: types[k.AttributeName], kind: k.KeyType }));
    return { index, pk: keys.find(k => k.kind === 'HASH')!, sk: keys.find(k => k.kind === 'RANGE') };
  };
  const primary = source(description.KeySchema);
  const indexes = [...(description.GlobalSecondaryIndexes ?? []), ...(description.LocalSecondaryIndexes ?? [])];
  const sources = [primary, ...indexes.map(idx => source(idx.KeySchema, idx.IndexName))];
  const request = run.request ?? readRequest(table, primary, {});
  const execute = (request: ReturnType<typeof readRequest>) => setRun(prev => ({ id: prev.id + 1, request }));

  return (
    <ContentLayout header={<Header variant="h1">{table}</Header>}>
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Overview</Header>}>
          <SpaceBetween size="m">
            <Details data={description} keys={['TableStatus', 'ItemCount', 'TableSizeBytes', 'CreationDateTime', 'TableArn', 'BillingModeSummary']} />
            <ExpandableSection headerText={`Keys and indexes (${indexes.length})`}>
              <ColumnLayout columns={3} variant="text-grid">
                <div><strong>Primary key</strong><Json value={description.KeySchema} maxHeight={180} /></div>
                <div><strong>Global secondary indexes</strong><Json value={description.GlobalSecondaryIndexes ?? []} maxHeight={180} /></div>
                <div><strong>Local secondary indexes</strong><Json value={description.LocalSecondaryIndexes ?? []} maxHeight={180} /></div>
              </ColumnLayout>
            </ExpandableSection>
          </SpaceBetween>
        </Container>
        <ReadForm table={table} sources={sources} execute={execute} />
        <Results key={run.id} table={table} primary={primary} request={request} reload={() => execute(request)} />
      </SpaceBetween>
    </ContentLayout>
  );
}

type Request = ReturnType<typeof readRequest>;
function ReadForm({ table, sources, execute }: { table: string; sources: DataSource[]; execute(request: Request): void }) {
  const [mode, setMode] = useState('scan');
  const [index, setIndex] = useState('');
  const [partition, setPartition] = useState('');
  const [sort, setSort] = useState({ op: '', value: '', end: '' });
  const [descending, setDescending] = useState(false);
  const [filters, setFilters] = useState<Filter[]>([]);
  const [error, setError] = useState<string>();
  const options = sources.map(s => ({ value: s.index ?? '', label: s.index ?? table, description: s.index ? 'Secondary index' : 'Table' }));
  const source = sources.find(s => s.index === index) ?? sources[0];
  const change = (i: number, patch: Partial<Filter>) => setFilters(filters.map((f, j) => i === j ? { ...f, ...patch } : f));
  const run = () => {
    try {
      execute(readRequest(table, source, mode === 'query' ? { partition, sort, descending, filters } : { filters }));
      setError(undefined);
    } catch (err) { setError((err as Error).message); }
  };
  return (
    <Container header={<Header variant="h2" actions={<Button variant="primary" onClick={run}>Run</Button>}>Scan or query items</Header>}>
      <SpaceBetween size="m">
        <SpaceBetween size="m" direction="horizontal" alignItems="end">
          <SegmentedControl label="Read operation" selectedId={mode} onChange={({ detail }) => setMode(detail.selectedId)}
            options={[{ id: 'scan', text: 'Scan' }, { id: 'query', text: 'Query' }]} />
          <FormField label="Table or index">
            <Select options={options} selectedOption={options.find(o => o.value === index)!} onChange={({ detail }) => {
              setIndex(detail.selectedOption.value!);
              setPartition('');
              setSort({ op: '', value: '', end: '' });
              setDescending(false);
            }} />
          </FormField>
          <Button onClick={() => setFilters([...filters, { name: '', type: 'S', op: '=', value: '' }])}>Add filter</Button>
        </SpaceBetween>
        {mode === 'query' && (
          <SpaceBetween size="m" direction="horizontal" alignItems="end">
            <FormField label={`Partition key: ${source.pk.name} (${source.pk.type})`}>
              <Input value={partition} onChange={({ detail }) => setPartition(detail.value)} placeholder="Partition key value" />
            </FormField>
            {source.sk && <>
              <FormField label={`Sort key: ${source.sk.name} (${source.sk.type})`}>
                <Select options={[{ value: '', label: 'Any' }, ...sortOps.filter(op => op !== 'begins_with' || source.sk?.type !== 'N').map(value => ({ value }))]}
                  selectedOption={{ value: sort.op, label: sort.op || 'Any' }} onChange={({ detail }) => setSort({ ...sort, op: detail.selectedOption.value! })} />
              </FormField>
              {sort.op && <FormField label="Sort key value"><Input value={sort.value} onChange={({ detail }) => setSort({ ...sort, value: detail.value })} /></FormField>}
              {sort.op === 'BETWEEN' && <FormField label="Upper bound"><Input value={sort.end} onChange={({ detail }) => setSort({ ...sort, end: detail.value })} /></FormField>}
              <Checkbox checked={descending} onChange={({ detail }) => setDescending(detail.checked)}>Descending</Checkbox>
            </>}
          </SpaceBetween>
        )}
        {filters.map((f, i) => (
          <SpaceBetween key={i} direction="horizontal" size="s" alignItems="end">
            <FormField label={i ? 'And filter attribute' : 'Filter attribute'}><Input value={f.name} onChange={({ detail }) => change(i, { name: detail.value })} /></FormField>
            <FormField label="Condition">
              <Select options={filterOps.map(value => ({ value }))} selectedOption={{ value: f.op }} onChange={({ detail }) => change(i, { op: detail.selectedOption.value! })} />
            </FormField>
            {!f.op.startsWith('attribute_') && <>
              <FormField label="Type">
                <Select options={['S', 'N', 'BOOL', 'B'].map(value => ({ value }))} selectedOption={{ value: f.type }}
                  onChange={({ detail }) => change(i, { type: detail.selectedOption.value as Filter['type'] })} />
              </FormField>
              <FormField label="Value"><Input value={f.value} onChange={({ detail }) => change(i, { value: detail.value })} /></FormField>
              {f.op === 'BETWEEN' && <FormField label="Upper bound"><Input value={f.end ?? ''} onChange={({ detail }) => change(i, { end: detail.value })} /></FormField>}
            </>}
            <Button ariaLabel={`Remove filter ${i + 1}`} onClick={() => setFilters(filters.filter((_, j) => j !== i))}>Remove</Button>
          </SpaceBetween>
        ))}
        {error && <Alert type="error">{error}</Alert>}
      </SpaceBetween>
    </Container>
  );
}

const raw = Symbol('DynamoDB item');
type Row = Record<string, string> & { [raw]: Item };

function Results({ table, primary, request, reload }: { table: string; primary: DataSource; request: Request; reload(): void }) {
  const notify = useNotify();
  const confirmDelete = useConfirmDelete();
  const [page, setPage] = useState<{ request: Request; cursor?: Item }>({ request });
  const [result, setResult] = useState<Awaited<ReturnType<typeof readPage>>>();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Item | 'new'>();
  const keyId = (item: Item) => JSON.stringify(itemKey(primary, item));

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    readPage(page.request, page.cursor, (op, input) => call('dynamodb', op, input)).then(next => {
      if (!active) return;
      setResult(prev => !prev ? next : {
        items: [...prev.items, ...next.items],
        evaluated: prev.evaluated === undefined || next.evaluated === undefined ? undefined : prev.evaluated + next.evaluated,
        cursor: next.cursor,
      });
      setLoading(false);
    }, error => {
      if (!active) return;
      notify.error(error);
      setFailed(true);
      setLoading(false);
    });
    return () => { active = false; };
  }, [page, notify]);

  const edit = async (row: Row) => {
    if (!request.input.IndexName) return setEditing(row[raw]);
    // Index projections can omit attributes; never edit a partial document.
    setBusy(true);
    try {
      const { Item } = await call('dynamodb', 'GetItem', { TableName: table, Key: itemKey(primary, row[raw]), ConsistentRead: true });
      if (!Item) throw new Error('Item no longer exists. Refresh the results.');
      setEditing(Item);
    } catch (err) { notify.error(err); } finally { setBusy(false); }
  };
  const remove = async (row: Row) => {
    if (!await confirmDelete({ type: 'item', name: keyId(row[raw]), warning: `This deletes the item from the base table ${table} and its indexes.` })) return;
    setBusy(true);
    if (await notify.run(() => call('dynamodb', 'DeleteItem', {
      TableName: table, Key: itemKey(primary, row[raw]), ConditionExpression: 'attribute_exists(#pk)',
      ExpressionAttributeNames: { '#pk': primary.pk.name },
    }), 'Item deleted')) reload();
    setBusy(false);
  };

  const attrs = [...new Set([primary.pk.name, ...(primary.sk ? [primary.sk.name] : []), ...(result?.items ?? []).flatMap(Object.keys)])];
  const rows = useMemo(() => result?.items.map(item => ({
    ...Object.fromEntries(Object.entries(item).map(([k, v]) => [k, cellText(v)])), [raw]: item,
  })), [result]);
  return (
    <>
      <ResourceTable<Row>
        key={JSON.stringify(attrs)}
        variant="container" title="Items" items={rows} loading={loading} trackBy={row => keyId(row[raw])} onReload={reload}
        description={
          <span className="inline-details">
            <span>{request.operation} · {String(request.input.IndexName ?? table)}{result?.evaluated !== undefined && ` · ${result.evaluated} evaluated`}</span>
            {failed ? <Button onClick={() => setPage({ ...page })}>Retry page</Button> :
              result?.cursor && <Button loading={loading} onClick={() => setPage({ request, cursor: result.cursor })}>Load more</Button>}
          </span>
        }
        columns={attrs.map(a => ({
          id: a, header: a === primary.pk.name ? a + ' (PK)' : a === primary.sk?.name ? a + ' (SK)' : a,
          sortingField: a, cell: row => Object.hasOwn(row, a) ? row[a] : '-',
        }))}
        actions={sel => <>
          <Button disabled={!sel || loading || busy} onClick={() => sel && remove(sel)}>Delete</Button>
          <Button disabled={!sel || loading || busy} onClick={() => sel && edit(sel)}>Edit</Button>
          <Button disabled={busy} onClick={() => setEditing('new')}>Create item</Button>
        </>}
      />
      {editing && <ItemEditor table={table} primary={primary} original={editing === 'new' ? undefined : editing}
        dismiss={() => setEditing(undefined)} reload={reload} />}
    </>
  );
}

function ItemEditor({ table, primary, original, dismiss, reload }: {
  table: string; primary: DataSource; original?: Item; dismiss(): void; reload(): void;
}) {
  const notify = useNotify();
  const keys = primary.sk ? [primary.pk, primary.sk] : [primary.pk];
  const initial = original ?? Object.fromEntries(keys.map(k => [k.name, { [k.type]: k.type === 'N' ? '0' : '' } as Item[string]]));
  const [typed, setTyped] = useState(() => plainJson(initial) === undefined);
  const [text, setText] = useState(() => plainJson(initial) ?? JSON.stringify(initial, null, 2));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const switchFormat = (typedNext: boolean) => {
    try {
      const item = parseItem(text, typed);
      const json = typedNext ? JSON.stringify(item, null, 2) : plainJson(item);
      if (json === undefined) throw new Error('Keep DynamoDB JSON to preserve sets, binary data or precise numbers.');
      setText(json);
      setTyped(typedNext);
      setError(undefined);
    } catch (err) { setError((err as Error).message); }
  };
  const save = async () => {
    setBusy(true);
    try {
      const { operation, input } = writeRequest(table, primary, parseItem(text, typed), original);
      await call('dynamodb', operation, input);
      notify.success('Item saved');
      dismiss();
      reload();
    } catch (err) {
      if (isNotImplemented(err)) notify.error(err);
      setError((err as Error).name === 'ConditionalCheckFailedException'
        ? original ? 'Item changed or was deleted. Refresh the results before editing.' : 'An item with this key already exists.'
        : (err as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <Modal visible size="large" header={original ? 'Edit item' : 'Create item'} onDismiss={() => !busy && dismiss()}
      footer={<Box float="right"><SpaceBetween direction="horizontal" size="xs">
        <Button variant="link" disabled={busy} onClick={dismiss}>Cancel</Button>
        <Button variant="primary" loading={busy} onClick={save}>Save</Button>
      </SpaceBetween></Box>}>
      <SpaceBetween size="m">
        <SegmentedControl label="Item format" selectedId={typed ? 'typed' : 'plain'} onChange={({ detail }) => switchFormat(detail.selectedId === 'typed')}
          options={[{ id: 'plain', text: 'Plain JSON', disabled: busy }, { id: 'typed', text: 'DynamoDB JSON', disabled: busy }]} />
        <FormField label="Item (JSON)" errorText={error}
          description={`${original ? 'Do not change' : 'Include'} ${keys.map(k => k.name + ' (' + k.type + ')').join(' and ')}. ${typed ? 'Quote numbers and encode binary values as base64.' : 'Use DynamoDB JSON for sets, binary values and precise numbers.'}`}>
          <div className="mono">
            <Textarea value={text} rows={16} spellcheck={false} disabled={busy} onChange={({ detail }) => { setText(detail.value); setError(undefined); }} />
          </div>
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
