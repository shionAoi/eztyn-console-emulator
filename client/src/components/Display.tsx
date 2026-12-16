import { ReactNode } from 'react';
import Box from '@cloudscape-design/components/box';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import StatusIndicator, { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';
import { pretty } from '../api';
import { humanize } from '../catalog';

export function Json({ value, maxHeight = 480 }: { value: unknown; maxHeight?: number }) {
  return (
    <pre className="json" style={{ maxHeight }}>
      {value === undefined ? '' : pretty(value)}
    </pre>
  );
}

const STATUS_FIELD = /(state|status|health|lifecycle)$/i;
const DATE_FIELD = /(time|date|created|updated|modified|timestamp|createdat|updatedat|notafter|notbefore)$/i;

function statusType(value: string): StatusIndicatorProps.Type {
  const v = value.toLowerCase().replace(/[\s-]/g, '_');
  if (/(fail|error|alarm|unhealthy|rollback|^red$|impaired|unavailable|incompatible)/.test(v)) return 'error';
  if (/(insufficient|warning|yellow|expired|degraded|pending_validation)/.test(v)) return 'warning';
  if (/(creat|pending|updat|modif|start|provision|in_progress|reboot|backing|deploying|registering|deleting|stopping|shutting|scheduled|queued)/.test(v)) return 'in-progress';
  if (/(stopped|disabled|inactive|deleted|terminated|deregistered|cancel|off$|paused|suspend)/.test(v)) return 'stopped';
  if (/(available|active|running|enabled|^ok$|in_?service|issued|succeeded|success|healthy|complete|ready|deployed|verified|green|attached|associated|online|open)/.test(v)) return 'success';
  return 'info';
}

/** Formats dates the way the console does: "December 12, 2026, 17:34:12 (UTC-05:00)". */
export function formatDate(v: string | number | Date): string {
  const d = typeof v === 'number' ? new Date(v < 1e11 ? v * 1000 : v) : new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  const offset = -d.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const hh = String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0');
  const mm = String(Math.abs(offset) % 60).padStart(2, '0');
  return `${d.toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })} (UTC${sign}${hh}:${mm})`;
}

const isTagList = (v: unknown): v is { Key: string; Value: string }[] =>
  Array.isArray(v) && v.length > 0 && v.every((t) => t && typeof t === 'object' && 'Key' in t);

/** Renders one field value; `field` (its path) decides status and date formatting. */
export function Value({ field, value }: { field: string; value: unknown }): ReactNode {
  if (value === undefined || value === null || value === '') return '-';
  const leaf = field.split('.').pop() ?? field;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string' && STATUS_FIELD.test(leaf)) return <StatusIndicator type={statusType(value)}>{value}</StatusIndicator>;
  if (DATE_FIELD.test(leaf) && (typeof value === 'number' || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)))) return formatDate(value);
  if (isTagList(value)) return value.map((t) => `${t.Key}=${t.Value}`).join(', ');
  if (Array.isArray(value)) {
    if (value.every((v) => typeof v !== 'object')) return value.join(', ') || '-';
    return <Box variant="code">{JSON.stringify(value).slice(0, 160)}</Box>;
  }
  if (typeof value === 'object') return <Box variant="code">{JSON.stringify(value).slice(0, 160)}</Box>;
  return String(value);
}

/** Key/value grid of an SDK response object. */
export function Details({ data, keys, columns = 3 }: { data: Record<string, unknown> | undefined; keys?: string[]; columns?: 1 | 2 | 3 | 4 }) {
  if (!data) return <StatusIndicator type="loading">Loading</StatusIndicator>;
  const entries = (keys ?? Object.keys(data).filter((k) => k !== '$metadata')).map((k) => {
    const v = data[k];
    return {
      label: humanize(k),
      value: v !== null && typeof v === 'object' && !isTagList(v) && !(Array.isArray(v) && v.every((x) => typeof x !== 'object'))
        ? <Json value={v} maxHeight={200} />
        : <Value field={k} value={v} />,
    };
  });
  return <KeyValuePairs columns={columns} items={entries} />;
}
