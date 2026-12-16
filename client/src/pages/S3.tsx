import { useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Icon from '@cloudscape-design/components/icon';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Tabs from '@cloudscape-design/components/tabs';
import ResourceTable from '../components/ResourceTable';
import FormModal from '../components/FormModal';
import { Details, formatDate, Json } from '../components/Display';
import { ApiError, call, isNotImplemented, objectUrl, region, uploadObject, useAsync } from '../api';
import { useConfirmDelete, useNotify, useSplitPanel } from '../context';
import {
  Bucket, Entry, copyInput, createBucketInput, deleteFolderMarkerInput, folderInput,
  listBuckets, listEntries, objectExists, objectInput, prefixTrail,
} from '../s3Objects';
import { S3Properties } from './S3Properties';

export function S3Buckets() {
  const navigate = useNavigate();
  const notify = useNotify();
  const confirmDelete = useConfirmDelete();
  const [creating, setCreating] = useState(false);
  const { data, loading, reload } = useAsync(() => listBuckets(input => call('s3', 'ListBuckets', input)), []);

  return (
    <>
      <ResourceTable<Bucket>
        title="Buckets"
        items={data}
        loading={loading}
        trackBy="Name"
        onReload={reload}
        columns={[
          { id: 'name', header: 'Name', sortingField: 'Name', cell: (b) => <Link href={`/s3/${b.Name}`} onFollow={(e) => { e.preventDefault(); navigate(`/s3/${b.Name}`); }}>{b.Name}</Link> },
          { id: 'region', header: 'Region', sortingField: 'BucketRegion', cell: b => b.BucketRegion ?? '-' },
          { id: 'created', header: 'Creation date', sortingField: 'CreationDate', cell: (b) => (b.CreationDate ? formatDate(b.CreationDate) : '-') },
        ]}
        actions={(sel) => (
          <>
            <Button disabled={!sel} onClick={async () => {
              if (sel && await confirmDelete({ type: 'bucket', name: sel.Name, warning: 'Buckets must be empty before they can be deleted.' }) && await notify.run(() => call('s3', 'DeleteBucket', { Bucket: sel.Name }), `Successfully deleted bucket ${sel.Name}`)) reload();
            }}>Delete</Button>
            <Button variant="primary" onClick={() => setCreating(true)}>Create bucket</Button>
          </>
        )}
      />
      {creating && (
        <FormModal
          title="Create bucket"
          fields={[{ key: 'name', label: 'Bucket name', description: `Region: ${region}` }]}
          onDismiss={() => setCreating(false)}
          onSubmit={async (v) => { await call('s3', 'CreateBucket', createBucketInput(v.name, region)); notify.success(`Created ${v.name}`); reload(); }}
        />
      )}
    </>
  );
}

const isTextual = (type = '', key: string) => /json|text|xml|yaml|javascript|csv/.test(type) || /\.(json|txt|md|csv|ya?ml|xml|log|js|ts|html|css)$/i.test(key);

function ObjectPreview({ bucket, entry }: { bucket: string; entry: Entry }) {
  const { data, error } = useAsync(async () => {
    const head = await call('s3', 'HeadObject', objectInput(bucket, entry));
    if (!isTextual(head.ContentType, entry.key) || !(head.ContentLength < 1_000_000)) return { head };
    const response = await fetch(objectUrl(bucket, entry.key, false, entry.versionId));
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new ApiError(body.name ?? 'Preview failed', body.message ?? response.statusText, response.status);
    }
    return { head, text: await response.text() };
  }, [bucket, entry.key, entry.versionId]);

  if (error) return <StatusIndicator type="error">Could not load object details</StatusIndicator>;
  return (
    <SpaceBetween size="l">
      <Details data={data?.head} keys={['ContentType', 'ContentLength', 'LastModified', 'ETag', 'StorageClass', 'VersionId', 'Metadata']} />
      {data?.text !== undefined && <Json value={data.text} />}
    </SpaceBetween>
  );
}

export function S3Bucket() {
  const bucket = useParams().bucket!;
  const [params, setParams] = useSearchParams();
  const prefix = params.get('prefix') ?? '';
  const tab = params.get('tab');
  const active = tab === 'versions' || tab === 'properties' ? tab : 'objects';
  const open = (path: string, page: string = active) => {
    setParams({ ...(path && { prefix: path }), ...(page !== 'objects' && { tab: page }) });
  };
  const objects = <BucketObjects key={JSON.stringify([bucket, prefix, active])} bucket={bucket} prefix={prefix} versions={active === 'versions'} open={open} />;
  return (
    <ContentLayout header={<Header variant="h1">{bucket}</Header>}>
      <Tabs activeTabId={active} onChange={({ detail }) => open(prefix, detail.activeTabId)}
        tabs={[
          { id: 'objects', label: 'Objects', content: objects },
          { id: 'versions', label: 'Versions', content: objects },
          { id: 'properties', label: 'Properties', content: <S3Properties key={bucket} bucket={bucket} /> },
        ]}
      />
    </ContentLayout>
  );
}

const exists = (Bucket: string, Key: string) => objectExists(() => call('s3', 'HeadObject', { Bucket, Key }));
const rowId = (entry: Entry) => JSON.stringify([entry.key, entry.versionId, entry.folder]);

function BucketObjects({ bucket, prefix, versions, open }: {
  bucket: string; prefix: string; versions: boolean; open(path: string): void;
}) {
  const notify = useNotify();
  const confirm = useConfirmDelete();
  const fileInput = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<Entry>();
  const [uploading, setUploading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [copying, setCopying] = useState<Entry>();
  const { data, loading, error, reload } = useAsync(() =>
    listEntries(bucket, prefix, versions, (operation, input) => call('s3', operation, input)), [bucket, prefix, versions]);

  const refresh = () => { setSelected(undefined); reload(); };
  const file = selected && data?.includes(selected) && !selected.folder && !selected.deleteMarker ? selected : undefined;
  useSplitPanel(file ? { header: file.key, content: <ObjectPreview key={rowId(file)} bucket={bucket} entry={file} /> } : null, [file]);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const key = prefix + file.name;
        try {
          const overwrite = await exists(bucket, key);
          if (overwrite && !await confirm({
            verb: 'Overwrite', type: 'object', name: `s3://${bucket}/${key}`,
            warning: 'This key already exists. Uploading a new file may replace the current contents.',
          })) continue;
          await uploadObject(bucket, key, file, !overwrite);
          notify.success(`Uploaded ${key}`);
        } catch (e) { notify.error(e); }
      }
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
      refresh();
    }
  };

  const remove = async (entry: Entry) => {
    const input = objectInput(bucket, entry);
    const confirmed = await confirm({
      type: entry.deleteMarker ? 'delete marker' : entry.versionId ? 'object version' : 'object',
      name: `s3://${bucket}/${entry.key}${entry.versionId ? ' (version ' + entry.versionId + ')' : ''}`,
      warning: entry.deleteMarker ? 'Removing this marker may make a previous version visible again.'
        : entry.versionId ? 'Only this version will be permanently removed.'
          : 'In a versioned bucket, S3 creates a delete marker. Otherwise the current contents may be lost.',
    });
    if (confirmed && await notify.run(() => call('s3', 'DeleteObject', input), `Deleted ${entry.key}`)) refresh();
  };

  const create = async (operation: string, input: { Bucket: string; Key: string }) => {
    try {
      if (await exists(input.Bucket, input.Key)) throw new Error('The destination already exists. Choose another name.');
      await call('s3', operation, input);
      notify.success(`Created s3://${input.Bucket}/${input.Key}`);
      refresh();
    } catch (e) {
      if (isNotImplemented(e)) notify.error(e);
      throw e;
    }
  };

  const trail = prefixTrail(prefix);
  const up = () => open(trail.at(-2)?.prefix ?? '');
  const removeMarker = async () => {
    if (!await confirm({
      type: 'folder marker', name: `s3://${bucket}/${prefix}`,
      warning: 'This deletes only the empty folder marker, not objects under this prefix.',
    })) return;
    if (await notify.run(async () => {
      const head = await call('s3', 'HeadObject', { Bucket: bucket, Key: prefix });
      await call('s3', 'DeleteObject', deleteFolderMarkerInput(bucket, prefix, head));
    }, `Deleted folder marker ${prefix}`)) up();
  };
  return (
    <>
      <ResourceTable<Entry>
        title={versions ? 'Object versions' : 'Objects'}
        variant="container"
        description={
          <span className="inline-details">
            <Link onFollow={() => open('')}>{bucket}</Link>
            {trail.map(part => (
              <span key={part.prefix}>/ <Link onFollow={() => open(part.prefix)}>{part.name || '(empty)'}</Link></span>
            ))}
          </span>
        }
        emptyAction={error ? <Button onClick={refresh}>Retry listing</Button> :
          !versions && prefix.endsWith('/') && data?.length === 0 &&
            <Button disabled={loading || uploading} onClick={removeMarker}>Delete folder marker</Button>}
        items={data}
        loading={loading}
        trackBy={rowId}
        onReload={refresh}
        onSelect={setSelected}
        columns={[
          { id: 'name', header: 'Name', sortingField: 'name', cell: e => e.folder
            ? <Link onFollow={() => open(e.key)}><Icon name="folder" /> {e.name}</Link> : e.name },
          { id: 'type', header: 'Type', cell: e => e.folder ? 'Folder' : e.deleteMarker ? 'Delete marker' : e.name.includes('.') ? e.name.split('.').pop() : 'Object' },
          ...(versions ? [
            { id: 'version', header: 'Version ID', cell: (e: Entry) => e.versionId ?? '-' },
            { id: 'latest', header: 'Latest', cell: (e: Entry) => e.latest === undefined ? '-' : e.latest ? 'Yes' : 'No' },
          ] : []),
          { id: 'modified', header: 'Last modified', sortingField: 'modified', cell: e => e.modified ? formatDate(e.modified) : '-' },
          { id: 'size', header: 'Size', sortingField: 'size', cell: e => e.size === undefined ? '-' : `${e.size.toLocaleString()} B` },
          { id: 'storage', header: 'Storage class', sortingField: 'storageClass', cell: e => e.storageClass ?? '-' },
        ]}
        actions={(sel) => (
          <>
            {prefix && <Button iconName="arrow-left" onClick={up}>Up</Button>}
            <Button disabled={!file} href={file ? objectUrl(bucket, file.key, true, file.versionId) : undefined} iconName="download">Download</Button>
            <Button disabled={!file} onClick={() => setCopying(file)}>Copy</Button>
            <Button disabled={!sel || sel.folder || uploading || loading} onClick={() => sel && remove(sel)}>Delete</Button>
            {!versions && <>
              <Button disabled={uploading} onClick={() => setCreating(true)}>Create folder</Button>
              <input ref={fileInput} type="file" multiple hidden onChange={(e) => upload(e.target.files)} />
              <Button variant="primary" iconName="upload" loading={uploading} onClick={() => fileInput.current?.click()}>Upload</Button>
            </>}
          </>
        )}
      />
      {creating && <FormModal
        title="Create folder"
        fields={[{ key: 'name', label: 'Folder name', description: `Location: s3://${bucket}/${prefix}` }]}
        onDismiss={() => setCreating(false)}
        onSubmit={({ name }) => create('PutObject', folderInput(bucket, prefix, name))}
      />}
      {copying && <FormModal
        title="Copy object"
        submitLabel="Copy"
        fields={[
          { key: 'source', label: 'Source', initial: `s3://${bucket}/${copying.key}`, disabled: true, description: copying.versionId && `Version: ${copying.versionId}` },
          { key: 'bucket', label: 'Destination bucket', initial: bucket },
          { key: 'key', label: 'Destination object key', initial: copying.key, description: 'Include the full prefix. Existing objects cannot be replaced.' },
        ]}
        onDismiss={() => setCopying(undefined)}
        onSubmit={v => create('CopyObject', copyInput(bucket, copying, v.bucket, v.key))}
      />}
    </>
  );
}
