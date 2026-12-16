import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Autosuggest from '@cloudscape-design/components/autosuggest';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import RequestEditor from '../components/RequestEditor';
import { Json } from '../components/Display';
import { ApiError, call, isNotImplemented, useAsync } from '../api';
import { useNotify } from '../context';
import { renderLimited } from '../components/Limited';
import { operationLimit } from '../limits';
import { parseRequest } from '../requestFields';

export default function Explorer() {
  const [params] = useSearchParams();
  const service = params.get('service') ?? 's3';
  return <ServiceExplorer key={service} service={service} />;
}

function ServiceExplorer({ service }: { service: string }) {
  const [params, setParams] = useSearchParams();
  const notify = useNotify();
  const services = useAsync(() => fetch('/api/services').then((r) => r.json() as Promise<string[]>), []);
  const operation = params.get('operation') ?? (params.has('service') ? '' : 'ListBuckets');
  const operations = useAsync(async () => {
    if (!/^[a-z0-9-]+$/.test(service)) throw new Error('Unknown service');
    const response = await fetch(`/api/services/${service}`);
    if (!response.ok) throw new Error(`Cannot load operations for ${service}.`);
    return response.json() as Promise<string[]>;
  }, [service]);
  const [payload, setPayload] = useState('{}');
  const [valid, setValid] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ operation: string; status: number; body: unknown; error?: boolean; unsupported?: boolean }>();

  const execute = async () => {
    setBusy(true);
    try {
      const body = await call(service, operation, parseRequest(payload));
      setResult({ operation, status: body.$metadata?.httpStatusCode ?? 200, body });
    } catch (e) {
      const err = e as ApiError;
      if (isNotImplemented(e)) notify.error(e);
      setResult({ operation, status: err.status ?? 0, body: { name: err.name, message: err.message }, error: true, unsupported: isNotImplemented(e) });
    } finally {
      setBusy(false);
    }
  };

  const ops = Array.isArray(operations.data) ? operations.data : [];
  const known = ops.includes(operation);

  return (
    <ContentLayout header={<Header variant="h1" description="Choose an operation and review its input before sending a local request.">API Explorer</Header>}>
      <SpaceBetween size="l">
        <Container header={<Header variant="h2" actions={<Button variant="primary" disabled={!valid || !known} loading={busy} onClick={execute}>Execute</Button>}>Request</Header>}>
          <SpaceBetween size="m">
            <ColumnLayout columns={2}>
              <FormField label="Service">
                <Select
                  selectedOption={{ value: service, label: `@aws-sdk/client-${service}` }}
                  options={(services.data ?? []).map((value) => ({ value, label: `@aws-sdk/client-${value}` }))}
                  filteringType="auto"
                  disabled={busy}
                  onChange={({ detail }) => setParams({ service: detail.selectedOption.value! })}
                  statusType={services.loading ? 'loading' : 'finished'}
                />
              </FormField>
              <FormField label="Operation" constraintText={`${ops.length} SDK operations`}
                errorText={operation && !known && !operations.loading ? 'Choose an operation from the list.' : operationLimit(service, operation)}>
                <Autosuggest
                  value={operation}
                  disabled={busy}
                  onChange={({ detail }) => setParams({ service, operation: detail.value }, { replace: true })}
                  options={ops.map((value) => ({ value }))}
                  filteringType="auto"
                  renderOption={renderLimited((value) => operationLimit(service, value))}
                  placeholder="e.g. ListBuckets"
                  enteredTextLabel={(v) => `Use "${v}"`}
                  virtualScroll
                  statusType={operations.loading ? 'loading' : 'finished'}
                />
              </FormField>
            </ColumnLayout>
            <RequestEditor service={service} operation={known ? operation : ''} value={payload} onChange={setPayload} onValidityChange={setValid} />
          </SpaceBetween>
        </Container>
        {result?.operation === operation && (
          <Container header={
            <Header variant="h2">
              Response{' '}
              <StatusIndicator type={result.unsupported ? 'warning' : result.error ? 'error' : 'success'}>
                {result.unsupported ? 'Not implemented by emulator' : `HTTP ${result.status}`}
              </StatusIndicator>
            </Header>
          }>
            <Json value={result.body} maxHeight={800} />
          </Container>
        )}
      </SpaceBetween>
    </ContentLayout>
  );
}
