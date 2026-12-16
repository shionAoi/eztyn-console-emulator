import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import ResourceTable from '../components/ResourceTable';
import { call, region } from '../api';
import { CATALOG } from '../catalog';
import { InventoryRow, inventorySources, loadSource } from '../inventory';

const options = [{ label: 'All services', value: '' }, ...CATALOG.map(s => ({ label: s.name, value: s.id })).sort((a,b) => a.label.localeCompare(b.label))];

export default function Resources() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const scope = options.find(o => o.value === params.get('service')) ?? options[0];
  const q = params.get('q') ?? '';
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{ rows: InventoryRow[]; errors: string[]; done: number }>({ rows: [], errors: [], done: 0 });
  const sources = inventorySources.filter(src => !scope.value || src.service.id === scope.value);
  const loading = result.done < sources.length;
  useEffect(() => {
    let cancelled = false;
    let next = 0;
    setResult({ rows: [], errors: [], done: 0 });
    async function worker() {
      while (!cancelled && next < sources.length) {
        const src = sources[next++];
        let rows: InventoryRow[] = [];
        let failure = '';
        try {
          rows = await loadSource(src, call, () => cancelled);
        } catch (e) {
          failure = src.service.name + ' / ' + src.resource.name + ': ' + (e instanceof Error ? e.message : String(e));
        }
        if (!cancelled) setResult(prev => ({
          rows: prev.rows.concat(rows), done: prev.done + 1,
          errors: failure ? [...prev.errors, failure] : prev.errors,
        }));
      }
    }
    for (let i = 0; i < 4; i++) void worker();
    return () => { cancelled = true; };
  }, [scope, refresh]);

  const query = q.trim().toLowerCase();
  const rows = result.rows.filter(row => [row.name, row.id, row.service, row.type].some(s => s.toLowerCase().includes(query)));
  const update = (service: string, text: string) => setParams({ ...(service && { service }), ...(text && { q: text }) }, { replace: true });
  return <ContentLayout header={<Header variant="h1" description={'Search local resource names, identifiers, types and services in ' + region}
    actions={<Button iconName="refresh" onClick={() => setRefresh(v => v + 1)}>Refresh</Button>}>Resource search</Header>}>
    <SpaceBetween size="m">
      <div className="resource-query">
        <Select ariaLabel="Service" filteringType="auto" options={options} selectedOption={scope} onChange={({ detail }) => update(detail.selectedOption.value ?? '', q)} />
        <Input ariaLabel="Search resources" type="search" value={q} placeholder="Search by resource name or ID" onChange={({detail}) => update(scope.value, detail.value)} />
      </div>
      {loading ? <StatusIndicator type="loading">Checking resource types ({result.done}/{sources.length})</StatusIndicator> :
        <Box color="text-body-secondary">{result.done - result.errors.length} of {sources.length} resource types checked</Box>}
      {!!result.errors.length && <Alert type="warning">
        <ExpandableSection headerText={result.errors.length + ' resource types unavailable — results are incomplete'}>
          {result.errors.map((message,i) => <div key={i}>{message}</div>)}
        </ExpandableSection>
      </Alert>}
      <ResourceTable title="Matching resources" variant="container" loading={loading && !rows.length} items={rows}
        trackBy={row => JSON.stringify([row.service, row.type, row.id, row.name])}
        columns={[
          { id: 'name', header: 'Resource name', sortingField: 'name', cell: row => <Link href={row.href} onFollow={e => { e.preventDefault(); navigate(row.href); }}>{row.name || row.id || row.type}</Link> },
          { id: 'service', header: 'Service', sortingField: 'service', cell: row => row.service },
          { id: 'type', header: 'Resource type', sortingField: 'type', cell: row => row.type },
          { id: 'id', header: 'Identifier', sortingField: 'id', cell: row => row.id || '–' },
        ]} />
    </SpaceBetween>
  </ContentLayout>;
}
