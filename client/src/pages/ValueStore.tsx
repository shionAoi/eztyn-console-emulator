import { useState } from 'react';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import ResourceTable from '../components/ResourceTable';
import FormModal, { Field } from '../components/FormModal';
import { Details, formatDate, Json } from '../components/Display';
import { collectPages } from '../pagination';
import { call, useAsync } from '../api';
import { useConfirmDelete, useNotify, useSplitPanel } from '../context';

interface Entry { name: string; type?: string; modified?: string; description?: string }

/** SSM Parameter Store and Secrets Manager share one list/view/create/edit/delete page. */
interface Store {
  title: string;
  noun: string;
  list(): Promise<Entry[]>;
  get(name: string): Promise<{ value: string; binary?: boolean; meta: Record<string, unknown> }>;
  create(v: Record<string, string>): Promise<unknown>;
  update(name: string, v: Record<string, string>): Promise<unknown>;
  remove(name: string): Promise<unknown>;
  fields: Field[];
}

const parameterStore: Store = {
  title: 'Parameters',
  noun: 'parameter',
  list: () => collectPages(input => call('ssm', 'DescribeParameters', input), { MaxResults: 50 }, r =>
    (r.Parameters ?? []).map((p: { Name: string; Type: string; LastModifiedDate?: string; Description?: string }) =>
      ({ name: p.Name, type: p.Type, modified: p.LastModifiedDate, description: p.Description }))),
  get: (name) => call('ssm', 'GetParameter', { Name: name, WithDecryption: true }).then((r) => ({ value: r.Parameter?.Value ?? '', meta: r.Parameter })),
  create: (v) => call('ssm', 'PutParameter', { Name: v.name, Value: v.value, Type: v.type, Description: v.description || undefined }),
  update: (name, v) => call('ssm', 'PutParameter', { Name: name, Value: v.value, Type: v.type, Overwrite: true }),
  remove: (name) => call('ssm', 'DeleteParameter', { Name: name }),
  fields: [
    { key: 'name', label: 'Name', description: 'For example /app/dev/db-url' },
    { key: 'type', label: 'Type', options: ['String', 'StringList', 'SecureString'] },
    { key: 'value', label: 'Value', multiline: true },
    { key: 'description', label: 'Description', optional: true },
  ],
};

const secretsManager: Store = {
  title: 'Secrets',
  noun: 'secret',
  list: () => collectPages(input => call('secrets-manager', 'ListSecrets', input), {}, r =>
    (r.SecretList ?? []).map((s: { Name: string; LastChangedDate?: string; Description?: string }) =>
      ({ name: s.Name, modified: s.LastChangedDate, description: s.Description }))),
  get: async (name) => {
    const r = await call('secrets-manager', 'GetSecretValue', { SecretId: name });
    return { binary: r.SecretBinary !== undefined, value: r.SecretString ?? '(binary secret)', meta: { ARN: r.ARN, VersionId: r.VersionId, VersionStages: r.VersionStages, CreatedDate: r.CreatedDate } };
  },
  create: (v) => call('secrets-manager', 'CreateSecret', { Name: v.name, SecretString: v.value, Description: v.description || undefined }),
  update: (name, v) => call('secrets-manager', 'PutSecretValue', { SecretId: name, SecretString: v.value }),
  remove: (name) => call('secrets-manager', 'DeleteSecret', { SecretId: name, ForceDeleteWithoutRecovery: true }),
  fields: [
    { key: 'name', label: 'Name' },
    { key: 'value', label: 'Secret value', description: 'Plain text or JSON key/value pairs', multiline: true },
    { key: 'description', label: 'Description', optional: true },
  ],
};

function ValuePanel({ store, name }: { store: Store; name: string }) {
  const { data } = useAsync(() => store.get(name), [name]);
  return (
    <SpaceBetween size="m">
      <Details data={data?.meta} />
      <Json value={data?.value} />
    </SpaceBetween>
  );
}

function ValueStorePage({ store }: { store: Store }) {
  const notify = useNotify();
  const confirmDelete = useConfirmDelete();
  const [selected, setSelected] = useState<Entry>();
  const [modal, setModal] = useState<'create' | { edit: Entry; value: string }>();
  const { data, loading, reload } = useAsync(store.list, [store]);

  useSplitPanel(selected ? { header: selected.name, content: <ValuePanel key={selected.name} store={store} name={selected.name} /> } : null, [selected]);

  const edit = async (entry: Entry) => {
    try {
      const result = await store.get(entry.name);
      if (result.binary) throw new Error('Binary secrets cannot be edited as text.');
      setModal({ edit: entry, value: result.value });
    } catch (e) {
      notify.error(e);
    }
  };

  return (
    <>
      <ResourceTable<Entry>
        title={store.title}
        items={data}
        loading={loading}
        trackBy="name"
        onReload={reload}
        onSelect={setSelected}
        columns={[
          { id: 'name', header: 'Name', sortingField: 'name', cell: (e) => e.name },
          ...(store === parameterStore ? [{ id: 'type', header: 'Type', cell: (e: Entry) => e.type ?? '-' }] : []),
          { id: 'description', header: 'Description', cell: (e) => e.description ?? '-' },
          { id: 'modified', header: 'Last modified', sortingField: 'modified', cell: (e) => (e.modified ? formatDate(e.modified) : '-') },
        ]}
        actions={(sel) => (
          <>
            <Button disabled={!sel} onClick={async () => {
              if (sel && await confirmDelete({ type: store.noun, name: sel.name }) && await notify.run(() => store.remove(sel.name), `Successfully deleted ${store.noun} ${sel.name}`)) {
                setSelected(undefined);
                reload();
              }
            }}>Delete</Button>
            <Button disabled={!sel} onClick={() => sel && edit(sel)}>Edit</Button>
            <Button variant="primary" onClick={() => setModal('create')}>Create {store.noun}</Button>
          </>
        )}
      />
      {modal === 'create' && (
        <FormModal
          title={`Create ${store.noun}`}
          fields={store.fields}
          onDismiss={() => setModal(undefined)}
          onSubmit={async (v) => { await store.create(v); notify.success(`Created ${v.name}`); reload(); }}
        />
      )}
      {modal && modal !== 'create' && (
        <FormModal
          title={`Edit ${modal.edit.name}`}
          submitLabel="Save"
          fields={store.fields
            .filter((f) => f.key !== 'description')
            .map((f) => ({ ...f, initial: f.key === 'name' ? modal.edit.name : f.key === 'value' ? modal.value : f.key === 'type' ? modal.edit.type : undefined, disabled: f.key === 'name' }))}
          onDismiss={() => setModal(undefined)}
          onSubmit={async (v) => {
            await store.update(modal.edit.name, v);
            notify.success(`Updated ${modal.edit.name}`);
            setSelected(undefined);
            reload();
          }}
        />
      )}
    </>
  );
}

export const Parameters = () => <ValueStorePage store={parameterStore} />;
export const Secrets = () => <ValueStorePage store={secretsManager} />;
