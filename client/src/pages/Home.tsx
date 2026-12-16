import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import Multiselect from '@cloudscape-design/components/multiselect';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { call, isNotImplemented, region, regionName } from '../api';
import { CATALOG, serviceById, serviceHome, ServiceDef } from '../catalog';
import { recentServices } from '../recent';
import { EmulatorArt } from '../components/EmulatorArt';
import { serviceLabel } from '../components/WorkspaceNav';
import { Glyph, ServiceIcon } from '../icons';
import { Favorite } from '../components/Favorites';
import { loadSource, primarySource } from '../inventory';
import type { Health } from '../App';

const defaults = ['s3', 'lambda', 'dynamodb', 'ec2', 'sqs', 'sns', 'iam', 'cloudwatch', 'secretsmanager', 'kms', 'states', 'eventbridge'];
const choices = CATALOG.map(s => ({ label: s.name, value: s.id, description: primarySource(s).resource.name }))
  .sort((a,b) => a.label.localeCompare(b.label));
const services = (ids: string[]) => ids.map(serviceById).filter((s): s is ServiceDef => !!s);
const settingsKey = 'homeOverview';

function loadOverview() {
  try {
    const ids = JSON.parse(localStorage.getItem(settingsKey) ?? 'null');
    if (Array.isArray(ids) && ids.length <= 12 && ids.length && ids.every(id => serviceById(id))) return ids as string[];
  } catch { /* Use default widgets if saved settings are unavailable. */ }
  return defaults;
}

type Count = number | 'Unsupported' | 'Unavailable';
interface HomeProps { health?: Health; identity?: { Account?: string; Arn?: string } }

export default function Home({ health, identity }: HomeProps) {
  const navigate = useNavigate();
  const recent = services(recentServices()).slice(0, 8);
  const [ids, setIds] = useState(loadOverview);
  const [draft, setDraft] = useState<string[]>();
  const [counts, setCounts] = useState<Record<string, Count>>({});
  const [refresh, setRefresh] = useState(0);
  const overview = services(ids);

  useEffect(() => {
    let cancelled = false;
    setCounts({});
    if (!health?.connected) return;
    for (const s of services(ids)) {
      function update(count: Count) {
        if (!cancelled) setCounts(prev => ({ ...prev, [s.id]: count }));
      }
      loadSource(primarySource(s), call, () => cancelled).then(
        rows => update(rows.length),
        error => update(isNotImplemented(error) ? 'Unsupported' : 'Unavailable'),
      );
    }
    return () => { cancelled = true; };
  }, [health?.connected, ids, refresh]);

  return (
    <div className="dashboard">
      <div className="row page-title">
        <h1>Dashboard</h1>
        <div className="actions">
          <button onClick={() => setDraft(ids)}><Glyph name="sliders-horizontal" size={15} />Customize</button>
          <button className="primary" onClick={() => navigate('/resources')}><Glyph name="search" size={16} />Search resources</button>
        </div>
      </div>
      <section className="health">
        <EmulatorArt />
        <div className="health-info">
          <div className="row">
            <h2>Emulator health</h2>
            <span className={'status ' + (!health ? 'pending' : health.connected ? 'online' : 'offline')}>
              <i />{!health ? 'Checking' : health.connected ? 'Healthy' : 'Unreachable'}
            </span>
          </div>
          <dl>
            <div><dt>Endpoint</dt><dd>{health?.endpoint || '–'}</dd></div>
            <div><dt>Region</dt><dd title={regionName(region)}>{region}</dd></div>
            <div><dt>Authentication</dt><dd>{health?.connected ? (health.auth ? 'SigV4' : 'Off') : '–'}</dd></div>
            <div><dt>Account ID</dt><dd>{identity?.Account ?? '–'}</dd></div>
            <div className="arn"><dt>Caller ARN</dt><dd>{identity?.Arn ?? '–'}</dd></div>
          </dl>
        </div>
      </section>
      <section>
        <div className="row section-title">
          <h2>Resource overview</h2>
          <span className="region">{region}</span>
          <button className="refresh" aria-label="Refresh counts" title="Refresh counts" disabled={!health?.connected} onClick={() => setRefresh(v => v + 1)}>
            <Glyph name="refresh-cw" size={15} />
          </button>
        </div>
        <div className="metrics">
          {overview.map(s => {
            const c = counts[s.id];
            return <Link className="metric" key={s.id} to={serviceHome(s)} title={s.name}>
              <div className="row">
                <span data-service={s.id}><ServiceIcon id={s.id} size={21} /></span>
                <strong>{serviceLabel(s)}</strong>
                <Glyph name="arrow-up-right" size={16} />
              </div>
              <div className="total">
                {!health?.connected ? <b>–</b> : c === undefined ? <StatusIndicator type="loading">Loading</StatusIndicator>
                  : typeof c === 'number' ? <b>{c}</b> : <StatusIndicator type="warning">{c}</StatusIndicator>}
                <span>{primarySource(s).resource.name}</span>
              </div>
            </Link>;
          })}
        </div>
      </section>
      <section>
        <div className="row section-title">
          <h2>{recent.length ? 'Recently visited' : 'Popular services'}</h2>
          <Link to="/services">View all services <Glyph name="chevron-right" size={14} /></Link>
        </div>
        <div className="shortcuts">
          {(recent.length ? recent : services(defaults.slice(0, 8))).map(s =>
            <div className="service-shortcut" key={s.id}>
              <Link to={serviceHome(s)}><ServiceIcon id={s.id} size={17} />{serviceLabel(s)}</Link>
              <Favorite service={s} />
            </div>)}
        </div>
      </section>
      <Modal visible={!!draft} header="Customize dashboard" closeAriaLabel="Close" onDismiss={() => setDraft(undefined)}
        footer={<Box float="right"><SpaceBetween direction="horizontal" size="xs">
          <Button variant="link" onClick={() => setDraft(undefined)}>Cancel</Button>
          <Button onClick={() => setDraft(defaults)}>Restore defaults</Button>
          <Button variant="primary" disabled={!draft?.length || draft.length > 12} onClick={() => {
            if (!draft) return;
            localStorage.setItem(settingsKey, JSON.stringify(draft));
            setIds(draft);
            setDraft(undefined);
          }}>Save changes</Button>
        </SpaceBetween></Box>}>
        <FormField label="Resource overview" description="Choose 1 to 12 services. Each count covers the indicated resource type."
          errorText={draft && (!draft.length || draft.length > 12) ? 'Select between 1 and 12 services.' : undefined}>
          <Multiselect options={choices} filteringType="auto" placeholder="Select services" selectedOptions={(draft ?? []).map(id => choices.find(o => o.value === id)!)}
            onChange={({detail}) => setDraft(detail.selectedOptions.map(o => o.value!))} />
        </FormField>
      </Modal>
    </div>
  );
}
