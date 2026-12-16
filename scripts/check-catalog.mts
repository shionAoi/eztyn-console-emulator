// Calls every catalog list operation through the running BFF and checks the item paths resolve.
// Usage: npm run check:catalog  (BFF must be running; BFF_URL overrides http://127.0.0.1:4057)
import { CATALOG, fillAction, getPath, humanize, itemsOf, RESOURCE_ACTIONS, serviceById } from '../client/src/catalog.ts';

const base = process.env.BFF_URL ?? 'http://127.0.0.1:4057';
const installed: string[] = await fetch(`${base}/api/services`).then((r) => r.json());

// humanize self-check
for (const [input, expected] of [['LoadBalancerName', 'Load balancer name'], ['State.Code', 'State code'], ['DBInstanceClass', 'DB instance class'], ['Attachments.0.VpcId', 'Attachments VPC ID'], ['ClusterArn', 'Cluster ARN']] as const) {
  const got = humanize(input);
  if (got !== expected) console.log(`humanize(${input}) = "${got}", expected "${expected}"`);
}

let failures = 0;

// fillAction self-check: ids with quotes must stay valid JSON.
const filled = fillAction({ Ids: ['{id}'], Arn: 'arn:x:{id}' }, 'a"b');
if (filled.Arn !== 'arn:x:a"b' || (filled.Ids as string[])[0] !== 'a"b') { failures++; console.log('FAIL fillAction', filled); }

// Every Actions entry must point at a catalog resource and a real SDK operation.
for (const [path, actions] of Object.entries(RESOURCE_ACTIONS)) {
  const [svcId, resId] = path.split('/');
  const svc = serviceById(svcId);
  if (!svc?.resources.some((r) => r.id === resId)) { failures++; console.log(`FAIL actions ${path}: no such catalog resource`); continue; }
  const ops: string[] = await fetch(`${base}/api/services/${svc.sdk}`).then((r) => r.json());
  for (const [label, op] of actions) if (!ops.includes(op)) { failures++; console.log(`FAIL actions ${path} "${label}": ${svc.sdk} has no ${op}`); }
}
await Promise.all(CATALOG.flatMap((svc) => {
  if (!installed.includes(svc.sdk)) {
    failures++;
    console.log(`FAIL ${svc.id}: @aws-sdk/client-${svc.sdk} is not installed`);
    return [];
  }
  return svc.resources.map(async (res) => {
    const label = `${svc.id}/${res.id} ${res.list}`;
    const r = await fetch(`${base}/api/call`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ service: svc.sdk, operation: res.list, input: res.input ?? {} }),
    });
    const body = await r.json();
    if (!r.ok) {
      // Organizations without an organization etc. are valid emulator states, not catalog bugs.
      const tolerated = /NotInUse|NotFound|AccessDenied/.test(body.name ?? '');
      if (!tolerated) failures++;
      console.log(`${tolerated ? 'WARN' : 'FAIL'} ${label}: ${r.status} ${body.name}: ${body.message}`);
      return;
    }
    if (getPath(body, res.items) === undefined) {
      // Some services omit empty lists entirely, so a missing path only fails when the output has other data.
      const keys = Object.keys(body).filter((k) => k !== '$metadata');
      const empty = keys.every((k) => !body[k] || typeof body[k] !== 'object' || Object.keys(body[k]).every((c) => !Array.isArray(body[k][c]) || !body[k][c].length));
      if (!empty) failures++;
      console.log(`${empty ? 'WARN' : 'FAIL'} ${label}: no "${res.items}" in output keys [${keys.join(', ')}]${empty ? ' (empty list, path unverified)' : ''}`);
      return;
    }
    const items = itemsOf(res, body);
    console.log(`ok   ${label}: ${items.length} item(s)`);
  });
}));
console.log(failures ? `\n${failures} failure(s)` : '\nall catalog list operations OK');
process.exit(failures ? 1 : 0);
