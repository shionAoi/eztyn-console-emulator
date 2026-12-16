import assert from 'node:assert/strict';
import test from 'node:test';
import * as catalog from '../client/src/catalog.ts';
import { operationSchema } from '../server/src/emulator.ts';

function resource(path: string) {
  const [id, group] = path.split('/');
  const resource = catalog.serviceById(id)?.resources.find(r => r.id === group);
  assert.ok(resource, path);
  return resource;
}

test('generic lists retain filters and flatten items from all pages', async () => {
  const res = resource('ec2/amis');
  const requests: unknown[] = [];
  const rows = await catalog.loadResourceRows(res, async (op, input) => {
    requests.push([op, input]);
    return input.NextToken ? { Images: [{ ImageId: 'second' }] } : { Images: [{ ImageId: 'first' }], NextToken: 'next' };
  });
  assert.deepEqual(rows, [{ ImageId: 'first' }, { ImageId: 'second' }]);
  assert.deepEqual(requests, [['DescribeImages', { Owners: ['self'] }], ['DescribeImages', { Owners: ['self'], NextToken: 'next' }]]);
});

test('expand paginated project identifiers in bounded batches and skip empty lists', async () => {
  const res = resource('codebuild/projects');
  const projects = Array.from({ length: 101 }, (_, i) => 'project-' + i);
  const batches: string[][] = [];
  const rows = await catalog.loadResourceRows(res, async (op, input) => {
    if (op === 'ListProjects') return input.nextToken ? { projects: projects.slice(100) } : { projects: projects.slice(0, 100), nextToken: 'next' };
    assert.equal(op, 'BatchGetProjects');
    const names = input.names as string[];
    batches.push(names);
    return { projects: names.map(name => ({ name, full: true })) };
  });
  assert.deepEqual(rows, projects.map(name => ({ name, full: true })));
  assert.deepEqual(batches, [projects.slice(0, 100), projects.slice(100)]);
  assert.deepEqual(await catalog.loadResourceRows(res, async op => { assert.equal(op, 'ListProjects'); return {}; }), []);
});

test('create forms and selection actions are wired to the intended resources', () => {
  const specs = [
    ['ec2/snapshots', 'CreateSnapshot', 'CreateVolume'],
    ['vpc/route-tables', 'CreateRouteTable', 'AssociateRouteTable'],
    ['lambda/event-source-mappings', 'CreateEventSourceMapping', 'UpdateEventSourceMapping'],
    ['lightsail/instances', 'CreateInstances', 'StartInstance'],
    ['dynamodb/backups', 'CreateBackup', 'RestoreTableFromBackup'],
    ['rds/clusters', 'CreateDBCluster', 'CreateDBClusterSnapshot'],
    ['pipes/pipes', 'CreatePipe', 'StartPipe'],
    ['emr-serverless/applications', 'CreateApplication', 'StartApplication'],
    ['cloudtrail/trails', 'CreateTrail', 'StartLogging'],
    ['cloudformation/stacks', 'CreateStack', 'DetectStackDrift'],
    ['ec2/instances', 'RunInstances', 'StartInstances'],
  ];
  for (const [path, create, operation] of specs) {
    const res = resource(path);
    assert.equal(res.create?.[0], create, path);
    assert.ok(res.actions?.some(([, op]) => op === operation), path + ' ' + operation);
  }
});

test('every catalog create and action references an installed command with all required field names', async () => {
  for (const path of Object.keys(catalog.RESOURCE_ACTIONS)) assert.equal(resource(path).actions, catalog.RESOURCE_ACTIONS[path]);
  for (const svc of catalog.CATALOG) for (const res of svc.resources) {
    const requests = res.create ? [res.create] : [];
    for (const [, op, input] of res.actions ?? []) {
      assert.ok(JSON.stringify(input).includes('{id}'), op);
      requests.push([op, catalog.fillAction(input, 'selected')]);
    }
    for (const [op, input] of requests) {
      const { fields } = await operationSchema(svc.sdk, op);
      const label = svc.id + '/' + res.id + ' ' + op;
      for (const field of fields.filter(f => f.required)) assert.ok(Object.hasOwn(input, field.name), label + ' missing ' + field.name);
      for (const [key, value] of Object.entries(input)) {
        const field = fields.find(f => f.name === key);
        assert.ok(field, label + ' unknown field ' + key);
        assert.equal(Array.isArray(value) ? 'array' : typeof value, field.kind, label + ' ' + key);
      }
    }
  }
});

test('action templates preserve literal IDs and cannot retarget a selected resource', () => {
  const template = { InstanceIds: ['{id}'], DryRun: true };
  const id = 'a"$&b';
  const selected = catalog.fillAction(template, id);
  assert.deepEqual(selected, { InstanceIds: [id], DryRun: true });
  assert.equal(catalog.matchesSelection(template, id, { ...selected, DryRun: false }), true);
  assert.equal(catalog.matchesSelection(template, id, { InstanceIds: [id, 'other'] }), false);
  assert.equal(catalog.matchesSelection(template, id, {}), false);
});
