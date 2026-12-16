import { decodeAttributes, decodeLambda, encodeAttributes, sdkInput } from './attributes.js';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { ENDPOINT, SERVICES, authEnabled, call, health, operations, operationSchema, requestFields } from './emulator.js';

const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'info' }, bodyLimit: 200 * 1024 * 1024 });

// Raw bodies for S3 uploads; clients send application/octet-stream and pass the real type as ?type=.
app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer' }, (_req, body, done) => done(null, body));

// SDK outputs contain Uint8Array blobs (e.g. Lambda Payload) and streams that JSON can't represent.
const toJson = (value: unknown) =>
  JSON.stringify(value, (_k, v) => {
    if (v instanceof Uint8Array) return Buffer.from(v).toString('utf8');
    if (v && typeof v === 'object' && typeof (v as Readable).pipe === 'function') return '[stream]';
    return v;
  });

app.setErrorHandler((err: Error & { statusCode?: number; $metadata?: { httpStatusCode?: number }; Code?: string }, _req, reply) => {
  const status = err.$metadata?.httpStatusCode ?? err.statusCode ?? 502;
  reply.code(status >= 400 ? status : 500).send({ name: err.name ?? err.Code, message: err.message, statusCode: status });
});

app.get('/api/health', async () => ({
  connected: await health(),
  endpoint: ENDPOINT,
  auth: authEnabled(),
}));

app.get('/api/services', async () => SERVICES);
app.get<{ Params: { service: string } }>('/api/services/:service', async (req) => operations(req.params.service));
app.get<{ Params: { service: string; operation: string } }>('/api/services/:service/:operation',
  async ({ params }) => requestFields(params.service, params.operation));

interface CallBody { service: string; operation: string; input?: unknown; region?: string }
app.post<{ Body: CallBody }>('/api/call', async (req, reply) => {
  const { service, operation, input, region } = req.body ?? ({} as CallBody);
  const dynamo = service === 'dynamodb' || service === 'dynamodb-streams';
  const payload = dynamo ? decodeAttributes(input) : service === 'lambda' ? decodeLambda(operation, input) : input;
  const { fields } = await operationSchema(service, operation);
  const out = await call(service, operation, sdkInput(payload, fields), region || 'us-east-1');
  return reply.type('application/json').send(toJson(dynamo ? encodeAttributes(out) : out));
});

interface ObjectQuery { bucket: string; key: string; region?: string; download?: string; type?: string; versionId?: string; ifNoneMatch?: string }

app.get<{ Querystring: ObjectQuery }>('/api/s3/object', async (req, reply) => {
  const { bucket, key, region, download } = req.query;
  const out = (await call('s3', 'GetObject', { Bucket: bucket, Key: key, VersionId: req.query.versionId }, region || 'us-east-1')) as {
    Body: Readable; ContentType?: string; ContentLength?: number;
  };
  reply.type(out.ContentType ?? 'application/octet-stream');
  if (out.ContentLength !== undefined) reply.header('content-length', out.ContentLength);
  if (download) reply.header('content-disposition', `attachment; filename="${encodeURIComponent(path.basename(key))}"`);
  return reply.send(out.Body);
});

app.put<{ Querystring: ObjectQuery; Body: Buffer }>('/api/s3/object', async (req) => {
  const { bucket, key, region, type } = req.query;
  return JSON.parse(toJson(await call('s3', 'PutObject', {
    Bucket: bucket, Key: key, Body: req.body, IfNoneMatch: req.query.ifNoneMatch === '1' ? '*' : undefined, ContentType: type || undefined,
  }, region || 'us-east-1')));
});

// Production: the BFF also serves the built React app.
const dist = process.env.CLIENT_DIST ?? path.resolve(import.meta.dirname, '../../client/dist');
if (fs.existsSync(dist)) {
  await app.register(fastifyStatic, { root: dist });
  app.setNotFoundHandler((req, reply) =>
    req.url.startsWith('/api/') ? reply.code(404).send({ name: 'NotFound', message: req.url }) : reply.sendFile('index.html'));
}

await app.listen({ host: process.env.HOST ?? '127.0.0.1', port: Number(process.env.PORT ?? 4057) });
