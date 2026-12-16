import { useCallback, useEffect, useRef, useState } from 'react';
import { useNotify } from './context';
import { RequestField } from './requestFields';

/** Regions grouped as in the console's region selector. */
export const REGION_GROUPS: [string, [string, string][]][] = [
  ['United States', [['us-east-1', 'US East (N. Virginia)'], ['us-east-2', 'US East (Ohio)'], ['us-west-1', 'US West (N. California)'], ['us-west-2', 'US West (Oregon)']]],
  ['Asia Pacific', [['ap-south-1', 'Asia Pacific (Mumbai)'], ['ap-northeast-3', 'Asia Pacific (Osaka)'], ['ap-northeast-2', 'Asia Pacific (Seoul)'], ['ap-southeast-1', 'Asia Pacific (Singapore)'],
    ['ap-southeast-2', 'Asia Pacific (Sydney)'], ['ap-northeast-1', 'Asia Pacific (Tokyo)']]],
  ['Canada', [['ca-central-1', 'Canada (Central)']]],
  ['Europe', [['eu-central-1', 'Europe (Frankfurt)'], ['eu-west-1', 'Europe (Ireland)'], ['eu-west-2', 'Europe (London)'], ['eu-west-3', 'Europe (Paris)'], ['eu-north-1', 'Europe (Stockholm)']]],
  ['South America', [['sa-east-1', 'South America (São Paulo)']]],
];
export const regionName = (code: string) => REGION_GROUPS.flatMap(([, rs]) => rs).find(([c]) => c === code)?.[1] ?? code;
export const region = localStorage.getItem('region') ?? 'us-east-1';
export const setRegion = (r: string) => { localStorage.setItem('region', r); location.reload(); };

export class ApiError extends Error {
  constructor(name: string, message: string, public status: number) {
    super(message);
    this.name = name;
  }
}

export const isNotImplemented = (e: unknown) =>
  e instanceof ApiError && (e.status === 501 || /NotImplemented|NotSupported/i.test(e.name));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function call<T = any>(service: string, operation: string, input: object = {}): Promise<T> {
  const res = await fetch('/api/call', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ service, operation, input, region }),
  });
  const body = await res.json().catch(() => ({ name: 'BadResponse', message: res.statusText }));
  if (!res.ok) throw new ApiError(body.name ?? 'Error', body.message ?? res.statusText, res.status);
  return body as T;
}

export async function fetchFields(service: string, operation: string) {
  const response = await fetch(`/api/services/${encodeURIComponent(service)}/${encodeURIComponent(operation)}`);
  if (!response.ok) throw new Error('SDK field information unavailable. You can still enter values manually.');
  return (await response.json() as { fields: RequestField[] }).fields;
}

export const objectUrl = (bucket: string, key: string, download = false, versionId?: string) =>
  `/api/s3/object?${new URLSearchParams({ bucket, key, region, ...(versionId ? { versionId } : {}), ...(download ? { download: '1' } : {}) })}`;

export async function uploadObject(bucket: string, key: string, file: File, ifNoneMatch = false) {
  const res = await fetch(`/api/s3/object?${new URLSearchParams({ bucket, key, region, type: file.type, ...(ifNoneMatch ? { ifNoneMatch: '1' } : {}) })}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/octet-stream' },
    body: file,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(body.name ?? 'Error', body.message ?? res.statusText, res.status);
  }
}

// Only the newest request for the active view may update its data or report errors.
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const notify = useNotify();
  const latest = useRef(0);
  const [state, setState] = useState<{ data?: T; loading: boolean; error?: unknown }>({ loading: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(() => {
    const current = ++latest.current;
    setState((s) => ({ ...s, loading: true }));
    fn().then(
      (data) => { if (current === latest.current) setState({ data, loading: false }); },
      (error) => { if (current !== latest.current) return; notify.error(error); setState({ loading: false, error }); },
    );
  }, deps);
  useEffect(() => {
    setState({ loading: true });
    reload();
    return () => { latest.current++; };
  }, [reload]);
  return { ...state, reload };
}

export const pretty = (v: unknown) => {
  if (typeof v === 'string') {
    try { return JSON.stringify(JSON.parse(v), null, 2); } catch { return v; }
  }
  return JSON.stringify(v, null, 2);
};

export const lastSegment = (s: string, sep = '/') => s.slice(s.lastIndexOf(sep) + 1);
