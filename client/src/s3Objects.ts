export interface Bucket { Name: string; CreationDate?: string; BucketRegion?: string }

export interface Entry {
  key: string;
  name: string;
  folder: boolean;
  size?: number;
  modified?: string;
  storageClass?: string;
  versionId?: string;
  deleteMarker?: boolean;
  latest?: boolean;
}

interface ObjectRecord {
  Key: string;
  Size?: number;
  LastModified?: string;
  StorageClass?: string;
  VersionId?: string;
  IsLatest?: boolean;
}

interface ObjectPage {
  CommonPrefixes?: { Prefix: string }[];
  Contents?: ObjectRecord[];
  Versions?: ObjectRecord[];
  DeleteMarkers?: ObjectRecord[];
  IsTruncated?: boolean;
  NextContinuationToken?: string;
  NextKeyMarker?: string;
  NextVersionIdMarker?: string;
}

export async function listBuckets(fetchPage: (input: object) => Promise<{ Buckets?: Bucket[]; ContinuationToken?: string }>) {
  const buckets: Bucket[] = [];
  const seen = new Set<string>();
  let token: string | undefined;
  do {
    const page = await fetchPage(token ? { ContinuationToken: token } : {});
    buckets.push(...page.Buckets ?? []);
    token = page.ContinuationToken;
    if (token && seen.has(token)) throw new Error('Repeated bucket pagination cursor.');
    if (token) seen.add(token);
  } while (token);
  return buckets;
}

export async function listEntries(
  bucket: string, prefix: string, versions: boolean,
  fetchPage: (operation: string, input: object) => Promise<ObjectPage>,
) {
  const base = { Bucket: bucket, Prefix: prefix, Delimiter: '/' };
  const folders = new Set<string>();
  const entries: Entry[] = [];
  const seen = new Set<string>();
  let cursor = {};
  while (true) {
    const page = await fetchPage(versions ? 'ListObjectVersions' : 'ListObjectsV2', { ...base, ...cursor });
    for (const { Prefix } of page.CommonPrefixes ?? []) folders.add(Prefix);
    const add = (row: ObjectRecord, deleteMarker: boolean) => {
      if (!versions && row.Key === prefix && !row.Size) return;
      if (versions && !row.VersionId) throw new Error('S3 omitted a version ID. Refresh before managing versions.');
      entries.push({
        key: row.Key, name: row.Key.slice(prefix.length) || (row.Size ? row.Key : '(folder marker)'), folder: false,
        size: row.Size, modified: row.LastModified, storageClass: row.StorageClass,
        versionId: versions ? row.VersionId : undefined, latest: row.IsLatest, deleteMarker,
      });
    };
    for (const row of (versions ? page.Versions : page.Contents) ?? []) add(row, false);
    if (versions) for (const row of page.DeleteMarkers ?? []) add(row, true);

    const token = versions ? page.NextKeyMarker : page.NextContinuationToken;
    if (!page.IsTruncated && !token) break;
    cursor = versions
      ? { KeyMarker: token, ...(page.NextVersionIdMarker && { VersionIdMarker: page.NextVersionIdMarker }) }
      : { ContinuationToken: token };
    const id = JSON.stringify(cursor);
    if (!token || seen.has(id)) throw new Error('Invalid or repeated S3 pagination cursor.');
    seen.add(id);
  }
  const directories: Entry[] = [...folders].map(key => ({ key, name: key.slice(prefix.length), folder: true }));
  return directories.concat(entries);
}

export function prefixTrail(prefix: string) {
  const parts = prefix.split('/');
  if (parts.at(-1) === '') parts.pop();
  return parts.map((name, i) => ({ name, prefix: parts.slice(0, i + 1).join('/') + '/' }));
}

export function objectInput(bucket: string, entry: Entry) {
  if (entry.folder) throw new Error('Select an object, not a folder.');
  return { Bucket: bucket, Key: entry.key, ...(entry.versionId && { VersionId: entry.versionId }) };
}

export function copyInput(source: string, entry: Entry, bucket: string, key: string) {
  if (entry.folder || entry.deleteMarker) throw new Error('Cannot copy a folder or delete marker.');
  if (source === bucket && key === entry.key) throw new Error('Choose a different destination.');
  if (!key.trim() || key.endsWith('/')) throw new Error('Enter an object key that does not end in a slash.');
  const path = [source, ...entry.key.split('/')].map(encodeURIComponent).join('/');
  const version = entry.versionId ? '?versionId=' + encodeURIComponent(entry.versionId) : '';
  return { Bucket: bucket, Key: key, CopySource: path + version, IfNoneMatch: '*' };
}

export function folderInput(bucket: string, prefix: string, name: string) {
  if (!name.trim() || name.includes('/') || name === '.' || name === '..') throw new Error('Enter a single folder name without slashes or relative paths.');
  return { Bucket: bucket, Key: prefix + name + '/', Body: '', IfNoneMatch: '*' };
}

export function deleteFolderMarkerInput(bucket: string, prefix: string, head: { ContentLength?: number; ETag?: string }) {
  if (!prefix.endsWith('/') || head.ContentLength !== 0 || !head.ETag) {
    throw new Error('Cannot verify this key is an empty folder marker.');
  }
  return { Bucket: bucket, Key: prefix, IfMatch: head.ETag };
}

export async function objectExists(head: () => Promise<unknown>) {
  try {
    await head();
    return true;
  } catch (e) {
    const error = e as { status?: number; name?: string };
    if (error.status === 404 && (error.name === 'NotFound' || error.name === 'NoSuchKey')) return false;
    throw e;
  }
}

export function versioningInput(bucket: string, status: string) {
  if (status !== 'Enabled' && status !== 'Suspended') throw new Error('Choose a valid versioning status.');
  return { Bucket: bucket, VersioningConfiguration: { Status: status } };
}

export function createBucketInput(bucket: string, region: string) {
  return { Bucket: bucket, ...(region !== 'us-east-1' && { CreateBucketConfiguration: { LocationConstraint: region } }) };
}
