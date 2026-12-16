import { useEffect, useState } from 'react';
import Box from '@cloudscape-design/components/box';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Textarea from '@cloudscape-design/components/textarea';
import { fetchFields, useAsync } from '../api';
import { optionLimits } from '../limits';
import { renderLimited } from './Limited';
import { editField, parseRequest, RequestField } from '../requestFields';

interface Props {
  service: string;
  operation: string;
  value: string;
  onChange(value: string): void;
  onValidityChange(valid: boolean): void;
}

const booleans = [{ value: '', label: 'Not set' }, { value: 'true', label: 'True' }, { value: 'false', label: 'False' }];

function FieldControl({ field, limits, current, text, change }: { field: RequestField; limits: Record<string, string>; current: unknown; text: string; change(text: string): void }) {
  if (field.kind === 'boolean') return (
    <Select options={booleans} selectedOption={booleans.find(o => o.value === text) ?? null}
      onChange={({ detail }) => change(detail.selectedOption.value!)} />
  );
  if (field.options && field.kind === 'string') return (
    <Select filteringType={field.options.length > 10 ? 'auto' : 'none'} virtualScroll={field.options.length > 100}
      renderOption={renderLimited(value => limits[value])}
      placeholder="Choose an option" selectedOption={text ? { value: text } : null}
      options={[...(field.required ? [] : [{ value: '', label: 'Not set' }]), ...field.options.map(value => ({ value }))]}
      onChange={({ detail }) => change(detail.selectedOption.value!)} />
  );
  if (field.options && field.kind === 'array' && (current === undefined || Array.isArray(current))) return (
    <Multiselect filteringType={field.options.length > 10 ? 'auto' : 'none'} virtualScroll={field.options.length > 100}
      renderOption={renderLimited(value => limits[value])}
      placeholder="Choose options" selectedOptions={(current ?? []).map(value => ({ value }))}
      options={field.options.map(value => ({ value }))}
      onChange={({ detail }) => change(detail.selectedOptions.length ? JSON.stringify(detail.selectedOptions.map(o => o.value)) : '')} />
  );
  if (['array', 'object', 'json'].includes(field.kind)) return (
    <div className="mono">
      <Textarea rows={4} value={text} spellcheck={false} placeholder={field.kind === 'array' ? '[]' : '{}'}
        onChange={({ detail }) => change(detail.value)} />
    </div>
  );
  if (!field.sensitive && (text.includes('\n') || field.kind === 'blob' || /MessageBody|PolicyDocument|Description$/.test(field.name))) {
    return <Textarea rows={3} value={text} onChange={({ detail }) => change(detail.value)} />;
  }
  return <Input value={text} type={field.sensitive ? 'password' : 'text'} onChange={({ detail }) => change(detail.value)} />;
}

export default function RequestEditor(props: Props) {
  // Each shape owns its metadata request and unfinished field drafts.
  return <OperationEditor key={`${props.service}/${props.operation}`} {...props} />;
}

function OperationEditor({ service, operation, value, onChange, onValidityChange }: Props) {
  const schema = useAsync(async () => operation ? fetchFields(service, operation) : undefined, [service, operation]);
  const [raw, setRaw] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, { text: string; error?: string }>>({});
  let input: Record<string, unknown> = {};
  let error: string | undefined;
  try { input = parseRequest(value); } catch (e) { error = (e as Error).message; }
  const valid = !error && !Object.values(drafts).some(d => d.error);
  useEffect(() => onValidityChange(valid), [valid, onValidityChange]);

  const fields = schema.data ?? [];
  const showJson = raw || !!error || !schema.data;
  const extras = Object.keys(input).filter(k => !fields.some(f => f.name === k));
  const primaryCount = fields.filter(f => f.required).length || 4;
  const optional = fields.slice(primaryCount);

  function change(field: RequestField, text: string) {
    let error: string | undefined;
    try {
      onChange(JSON.stringify(editField(input, field.name, field.kind, text), null, 2));
    } catch (e) {
      error = (e as Error).message;
    }
    // Keep incomplete JSON and number drafts editable without sending the last valid value.
    setDrafts(previous => ({ ...previous, [field.name]: { text, error } }));
  }

  function renderField(field: RequestField) {
    const { name, kind, required, members } = field;
    const current = input[name];
    const serialized = typeof current === 'string' && kind !== 'json' ? current : JSON.stringify(current, null, 2);
    const text = drafts[name]?.text ?? serialized ?? '';
    const type = ['object', 'array'].includes(kind) ? `JSON ${kind}` : kind;
    const limits = optionLimits(service, operation, name);
    const problems = (Array.isArray(current) ? current : [current]).filter(v => typeof v === 'string' && limits[v]).map(v => `${v}: ${limits[v]}`);
    return (
      <FormField key={name} label={name} errorText={drafts[name]?.error ?? (problems.join(' ') || undefined)}
        constraintText={`${required ? 'Required' : 'Optional'} · ${type}${members?.length ? ' · Fields: ' + members.join(', ') : ''}`}>
        <FieldControl field={field} limits={limits} current={current} text={text} change={next => change(field, next)} />
      </FormField>
    );
  }

  if (schema.loading && operation) return <StatusIndicator type="loading">Loading request fields</StatusIndicator>;
  return (
    <SpaceBetween size="m">
      {schema.data && (
        <SegmentedControl label="Request format" selectedId={showJson ? 'json' : 'fields'}
          options={[{ id: 'fields', text: 'Form', disabled: !!error }, { id: 'json', text: 'JSON', disabled: !showJson && !valid }]}
          onChange={({ detail }) => { setRaw(detail.selectedId === 'json'); setDrafts({}); }} />
      )}
      {showJson ? (
        <FormField label="Input (JSON)" errorText={error} description="Use a JSON object with the field names expected by the selected SDK command.">
          <div className="mono"><Textarea value={value} onChange={({ detail }) => { setRaw(true); onChange(detail.value); }} rows={10} spellcheck={false} /></div>
        </FormField>
      ) : (
        <>
          {!fields.length && <Box>This operation has no input fields.</Box>}
          {!!extras.length && <Box>Unknown fields — correct or remove these in JSON before executing: {extras.join(', ')}</Box>}
          {fields.slice(0, primaryCount).map(renderField)}
          {!!optional.length && (
            <ExpandableSection headerText={`Optional parameters (${optional.length})`}
              defaultExpanded={optional.some(f => Object.hasOwn(input, f.name))}>
              <SpaceBetween size="m">{optional.map(renderField)}</SpaceBetween>
            </ExpandableSection>
          )}
        </>
      )}
    </SpaceBetween>
  );
}
