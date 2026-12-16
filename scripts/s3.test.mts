import assert from 'node:assert/strict';
import test from 'node:test';
import { deleteFolderMarkerInput, createBucketInput, copyInput, folderInput, listBuckets, listEntries, objectInput, objectExists, prefixTrail, versioningInput } from '../client/src/s3Objects.ts';

test('lists all buckets with the ListBuckets continuation field', async () => {
  const requests: object[] = [];
  const buckets = await listBuckets(async (input) => {
    requests.push(input);
    return requests.length === 1 ? { Buckets: [{ Name: 'one' }], ContinuationToken: 'token' } : { Buckets: [{ Name: 'two' }] };
  });
  assert.deepEqual(requests, [{}, { ContinuationToken: 'token' }]);
  assert.deepEqual(buckets.map(b => b.Name), ['one', 'two']);
});

test('object listing follows opaque tokens, retaining folders, zero-byte files and exact keys', async () => {
  const requests: object[] = [];
  const rows = await listEntries('demo', 'a//', false, async (op, input) => {
    requests.push([op, input]);
    return requests.length === 1
      ? { CommonPrefixes: [{ Prefix: 'a//x/' }], Contents: [{ Key: 'a//' }, { Key: 'a//a.txt', Size: 0 }], IsTruncated: true, NextContinuationToken: 'a+/=' }
      : { Contents: [{ Key: 'a//z' }] };
  });
  const base = { Bucket: 'demo', Prefix: 'a//', Delimiter: '/' };
  assert.deepEqual(requests, [['ListObjectsV2', base], ['ListObjectsV2', { ...base, ContinuationToken: 'a+/=' }]]);
  assert.deepEqual(rows.map(r => [r.name, r.folder, r.size]), [['x/', true, undefined], ['a.txt', false, 0], ['z', false, undefined]]);
  assert.deepEqual(objectInput('demo', rows[1]), { Bucket: 'demo', Key: 'a//a.txt' });
  assert.deepEqual(prefixTrail('a//x/').map(p => p.prefix), ['a/', 'a//', 'a//x/']);
});

test('version paging carries both markers, keeps delete markers distinct and targets the exact version', async () => {
  const requests: object[] = [];
  const rows = await listEntries('demo', '', true, async (op, input) => {
    requests.push([op, input]);
    return requests.length === 1
      ? { DeleteMarkers: [{ Key: 'x', VersionId: 'v2', IsLatest: true }], NextKeyMarker: 'x', NextVersionIdMarker: 'v2', IsTruncated: true }
      : { Versions: [{ Key: 'x', VersionId: 'null', Size: 23 }] };
  });
  const base = { Bucket: 'demo', Prefix: '', Delimiter: '/' };
  assert.deepEqual(requests, [['ListObjectVersions', base], ['ListObjectVersions', { ...base, KeyMarker: 'x', VersionIdMarker: 'v2' }]]);
  assert.deepEqual(rows.map(r => [r.versionId, r.deleteMarker]), [['v2', true], ['null', false]]);
  assert.deepEqual(objectInput('demo', rows[1]), { Bucket: 'demo', Key: 'x', VersionId: 'null' });
  assert.throws(() => copyInput('demo', rows[0], 'demo', 'y'), /delete marker/);
  await assert.rejects(listEntries('demo', '', true, async () => ({ Versions: [{ Key: 'x' }] })), /version ID/);
});

test('incomplete and repeated pagination cursors cannot silently truncate a listing or loop', async () => {
  await assert.rejects(listEntries('demo', '', true, async () => ({ IsTruncated: true })), /cursor/);
  await assert.rejects(listEntries('demo', '', false, async () => ({ IsTruncated: true, NextContinuationToken: 'x' })), /cursor/);
});

test('copy encodes raw keys and version IDs once and never replaces a destination', () => {
  const entry = { name: '雪 +?#%.txt', key: 'docs/雪 +?#%.txt', folder: false, versionId: 'a+/=' };
  assert.deepEqual(copyInput('demo', entry, 'target', 'summary.txt'), {
    Bucket: 'target', Key: 'summary.txt', CopySource: 'demo/docs/%E9%9B%AA%20%2B%3F%23%25.txt?versionId=a%2B%2F%3D', IfNoneMatch: '*',
  });
  assert.throws(() => copyInput('demo', entry, 'demo', entry.key), /different/);
  assert.throws(() => copyInput('demo', entry, 'target', 'folder/'), /object key/);
});

test('creates an empty folder marker only for a new single folder name', () => {
  assert.deepEqual(folderInput('demo', 'a/', 'logs'), { Bucket: 'demo', Key: 'a/logs/', Body: '', IfNoneMatch: '*' });
  for (const name of ['.', '..', '', '   ', 'parent/child']) assert.throws(() => folderInput('demo', '', name), /folder name/);
});

test('a failed existence check never authorizes an overwrite unless S3 reports not found', async () => {
  assert.equal(await objectExists(async () => ({})), true);
  assert.equal(await objectExists(async () => { throw { status: 404, name: 'NotFound' }; }), false);
  const failure = new Error('access denied');
  await assert.rejects(objectExists(async () => { throw failure; }), failure);
});

test('versioning writes only supported status transitions', () => {
  assert.deepEqual(versioningInput('demo', 'Enabled'), { Bucket: 'demo', VersioningConfiguration: { Status: 'Enabled' } });
  assert.deepEqual(versioningInput('demo', 'Suspended'), { Bucket: 'demo', VersioningConfiguration: { Status: 'Suspended' } });
  assert.throws(() => versioningInput('demo', 'Disabled'), /versioning/);
});

test('bucket creation preserves us-east-1 defaults and sends the selected location elsewhere', () => {
  assert.deepEqual(createBucketInput('test', 'us-east-1'), { Bucket: 'test' });
  assert.deepEqual(createBucketInput('test', 'eu-west-2'), { Bucket: 'test', CreateBucketConfiguration: { LocationConstraint: 'eu-west-2' } });
});

test('folder removal addresses only the verified zero-byte marker, never its descendants', () => {
  const head = { ContentLength: 0, ETag: '"abc"' };
  assert.deepEqual(deleteFolderMarkerInput('demo', 'a/b/', head), { Bucket: 'demo', Key: 'a/b/', IfMatch: '"abc"' });
  for (const key of ['', 'file']) assert.throws(() => deleteFolderMarkerInput('demo', key, head), /marker/);
  assert.throws(() => deleteFolderMarkerInput('demo', 'a/', { ...head, ContentLength: 5 }), /marker/);
  assert.throws(() => deleteFolderMarkerInput('demo', 'a/', { ContentLength: 0 }), /marker/);
});

test('a non-empty object whose key ends in a slash is not hidden as a folder marker', async () => {
  const rows = await listEntries('demo', 'a/', false, async () => ({ Contents: [{ Key: 'a/', Size: 42 }] }));
  assert.deepEqual(rows.map(r => [r.key, r.name, r.folder, r.size]), [['a/', 'a/', false, 42]]);
});
