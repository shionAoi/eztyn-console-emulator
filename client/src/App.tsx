import { useEffect, useRef, useState } from 'react';
import { Link, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { applyDensity, applyMode, Density, Mode } from '@cloudscape-design/global-styles';
import AppLayout from '@cloudscape-design/components/app-layout';
import Autosuggest, { AutosuggestProps } from '@cloudscape-design/components/autosuggest';
import BreadcrumbGroup from '@cloudscape-design/components/breadcrumb-group';
import Flashbar from '@cloudscape-design/components/flashbar';
import SplitPanel from '@cloudscape-design/components/split-panel';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import { WorkspaceNav } from './components/WorkspaceNav';
import { call, region, REGION_GROUPS, regionName, setRegion } from './api';
import { CATALOG, CATEGORIES, serviceForSegment, serviceHome, ServiceDef } from './catalog';
import { useFlashes, useSplitState } from './context';
import { visitService } from './recent';
import { Glyph, categoryIconUrl, serviceIconUrl } from './icons';
import HelpPanel from '@cloudscape-design/components/help-panel';
import Modal from '@cloudscape-design/components/modal';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import { Favorite } from './components/Favorites';
import logo from './console-logo.svg';
import Resources from './pages/Resources';
import Home from './pages/Home';
import AllServices from './pages/AllServices';
import { NotFound, ResourceDetail, ResourceList, ServiceLanding } from './pages/Generic';
import { S3Bucket, S3Buckets } from './pages/S3';
import { LambdaFunction, LambdaFunctions } from './pages/Lambda';
import { DynamoTable, DynamoTables } from './pages/DynamoDB';
import { SqsQueue, SqsQueues } from './pages/SQS';
import { SnsTopic, SnsTopics } from './pages/SNS';
import Iam from './pages/IAM';
import { LogEvents, LogGroup, LogGroups, LogsInsights } from './pages/Logs';
import { Parameters, Secrets } from './pages/ValueStore';
import Explorer from './pages/Explorer';

export interface Health { connected: boolean; endpoint: string; auth: boolean }

function useHealth() {
  const [health, setHealth] = useState<Health>();
  useEffect(() => {
    const poll = () => fetch('/api/health').then((r) => r.json()).then(setHealth, () => setHealth({ connected: false, endpoint: '', auth: false }));
    poll();
    const id = setInterval(poll, 5000);
    return () => clearInterval(id);
  }, []);
  return health;
}

function usePreference(key: string, initial: string, apply: (v: string) => void) {
  const [value, setValue] = useState(() => localStorage.getItem(key) ?? initial);
  useEffect(() => { apply(value); localStorage.setItem(key, value); }, [key, value, apply]);
  return [value, setValue] as const;
}
const applyTheme = (v: string) => applyMode(v === 'dark' ? Mode.Dark : Mode.Light);
const applyDens = (v: string) => applyDensity(v === 'compact' ? Density.Compact : Density.Comfortable);

const navLinks = (s: ServiceDef) => [
  ...(s.links ?? []).map((l) => ({ text: l.text, href: l.href })),
  ...s.resources.map((r) => ({ text: r.name, href: `/${s.id}/${r.id}` })),
];

// Search options: services first, then their resource pages ("features"), like the console search.
const SEARCH_OPTIONS: AutosuggestProps.OptionGroup[] = [
  { label: 'Services', options: CATALOG.map((s) => ({ value: serviceHome(s), label: s.name, description: s.description, tags: [s.category], iconUrl: serviceIconUrl(s.id), iconAlt: s.name })) },
  { label: 'Features', options: CATALOG.flatMap((s) => navLinks(s).map((l) => ({ value: l.href, label: l.text, description: s.name, iconUrl: serviceIconUrl(s.id), iconAlt: s.name }))) },
  { label: 'Tools', options: [{ value: '/resources', label: 'Resource search', description: 'Find local resources by name or ID' }, { value: '/explorer', label: 'API Explorer', description: 'Run any SDK operation against the emulator' }] },
];

const formatAccount = (a: string) => a.replace(/^(\d{4})(\d{4})(\d{4})$/, '$1-$2-$3');

export default function App() {
  const navigate = useNavigate();
  const { pathname, search: query } = useLocation();
  const flashes = useFlashes();
  const split = useSplitState();
  const health = useHealth();
  const [search, setSearch] = useState('');
  const [showConnection, setShowConnection] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [splitOpen, setSplitOpen] = useState(true);
  const [navOpen, setNavOpen] = useState(() => window.innerWidth > 960);
  const [about, setAbout] = useState(false);
  const mobileToggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 760px)');
    const resize = () => setNavOpen(!mobile.matches);
    mobile.addEventListener('change', resize);
    return () => mobile.removeEventListener('change', resize);
  }, []);
  useEffect(() => {
    if (!navOpen || window.innerWidth > 760) return;
    document.querySelector<HTMLButtonElement>('#workspace-nav button')?.focus();
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setNavOpen(false);
      mobileToggle.current?.focus();
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [navOpen]);
  useEffect(() => {
    if (window.innerWidth <= 760) setNavOpen(false);
  }, [pathname, query]);
  const [theme, setTheme] = usePreference('theme', 'dark', applyTheme);
  const [density, setDensity] = usePreference('density', 'compact', applyDens);
  const [identity, setIdentity] = useState<{ Account?: string; Arn?: string }>();
  const searchRef = useRef<AutosuggestProps.Ref>(null);

  const segments = pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const service = serviceForSegment(segments[0]);

  useEffect(() => { if (service) visitService(service.id); }, [service]);
  useEffect(() => {
    let active = true;
    setIdentity(undefined);
    if (health?.connected) call('sts', 'GetCallerIdentity').then(data => { if (active) setIdentity(data); }, () => undefined);
    return () => { active = false; };
  }, [health?.connected]);
  useEffect(() => {
    // Alt+S focuses the search box, without leaving the current page.
    const onKey = (e: KeyboardEvent) => { if (e.altKey && e.key.toLowerCase() === 's') { e.preventDefault(); searchRef.current?.focus(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const findResources = (text: string) => {
    const term = text.trim();
    if (!term) return;
    setSearch('');
    navigate('/resources?q=' + encodeURIComponent(term));
  };

  const follow = (e: CustomEvent<{ href?: string; external?: boolean }>) => {
    if (e.detail.external || !e.detail.href) return;
    e.preventDefault();
    navigate(e.detail.href);
  };

  // Breadcrumbs: Service > Resource > item for catalog pages; Service > path for bespoke pages.
  const resource = service && service.id === segments[0] ? service.resources.find((r) => r.id === segments[1]) : undefined;
  const breadcrumbs = !service ? [] : [
    { text: service.name, href: serviceHome(service) },
    ...(resource
      ? [{ text: resource.name, href: `/${service.id}/${resource.id}` }, ...(segments[2] ? [{ text: segments[2], href: pathname }] : [])]
      : segments.slice(1).map((s, i) => ({ text: s, href: '/' + segments.slice(0, i + 2).map(encodeURIComponent).join('/') }))),
  ];
  const bespokeLink = service?.links?.find((l) => l.href === pathname + query && segments.length === 1);
  // Log pages follow the console's "CloudWatch > Log management > group > Log events" trail.
  if (segments[0] === 'logs' && segments.length > 1) {
    breadcrumbs.splice(1, 0, { text: 'Log management', href: '/logs' });
    if (segments[2] === 'events') breadcrumbs[3] = { text: new URLSearchParams(query).get('stream') ?? 'Log events', href: pathname + query };
  }
  if (bespokeLink) breadcrumbs.push({ text: bespokeLink.text, href: bespokeLink.href });
  if (!service && segments[0]) breadcrumbs.push({ text: segments[0] === 'resources' ? 'Resource search' : segments[0] === 'services' ? 'All services' : segments[0] === 'explorer' ? 'API Explorer' : segments[0], href: pathname });

  const nav = service ? navLinks(service) : [];
  const here = pathname + query;
  // Longest nav href that is the current page or one of its parents.
  const activeHref = nav.map((l) => l.href)
    .filter((h) => here === h || (!h.includes('?') && (pathname === h || pathname.startsWith(h + '/'))))
    .sort((a, b) => b.length - a.length)[0];

  const account = identity?.Account;
  const user = identity?.Arn?.split('/').pop() ?? 'emulator';

  return (
    <>
      <header id="top-nav">
        <button ref={mobileToggle} className="mobile-nav" aria-label="Toggle sidebar" aria-expanded={navOpen} aria-controls="workspace-nav" onClick={() => setNavOpen(v => !v)}><Glyph name="menu" /></button>
        <Link className="brand" to="/" aria-label="EZTYN CONSOLE SIMULATOR">
          <img src={logo} alt="" width="32" height="32" />
          <span>EZTYN<small>CONSOLE SIMULATOR</small></span>
        </Link>
        <button className="environment" onClick={() => setShowConnection(true)} title={health?.endpoint}
          aria-description={!health ? 'Checking connection' : health.connected ? 'Connected' : 'Emulator unreachable'}>
          <i className={!health ? 'pending' : health.connected ? 'online' : 'offline'} />LOCAL EMULATION
        </button>
        <div className="omnibox">
          <Glyph name="search" />
          <Autosuggest
            ref={searchRef}
            value={search}
            onChange={({ detail }) => setSearch(detail.value)}
            onSelect={({ detail }) => {
              setSearch('');
              if (detail.selectedOption?.value) navigate(detail.selectedOption.value);
              else findResources(detail.value);
            }}
            onKeyUp={({ detail }) => {
              // With no highlighted suggestion, Enter closes Cloudscape's menu without selecting an item.
              if (detail.key === 'Enter') findResources(search);
            }}
            options={SEARCH_OPTIONS}
            filteringType="auto"
            placeholder="Find local services and resources…"
            enteredTextLabel={(v) => `Search resources for "${v}"`}
            ariaLabel="Search services, features and tools"
            empty="No matching services"
            virtualScroll
          />
          <kbd>Alt S</kbd>
        </div>
        <div className="utilities">
          <div className="service-menu">
            <ButtonDropdown onItemFollow={follow} items={[
                { id: 'all', text: 'All services', href: '/services' },
                ...CATEGORIES.map((cat) => ({
                  id: cat,
                  text: cat,
                  iconUrl: categoryIconUrl(cat),
                  items: CATALOG.filter((s) => s.category === cat).sort((a, b) => a.name.localeCompare(b.name))
                    .map((s) => ({ id: s.id, text: s.name, href: serviceHome(s), iconUrl: serviceIconUrl(s.id), iconAlt: s.name })),
                })).filter((g) => g.items.length),
            ]}>Services</ButtonDropdown>
          </div>
          <ButtonDropdown ariaLabel={`Region: ${regionName(region)}`}
            items={REGION_GROUPS.map(([group, regions]) => ({
              id: group, text: group, items: regions.map(([code, name]) => ({
                id: code, text: name + ' (' + code + ')', checked: code === region, itemType: 'checkbox' as const,
              })),
            }))}
            onItemClick={({ detail }) => { if (detail.id !== region) setRegion(detail.id); }}>
            <span className="inline-details"><Glyph name="globe" size={16} />{region}</span>
          </ButtonDropdown>
          <ButtonDropdown ariaLabel={account ? user + ' @ ' + formatAccount(account) : 'Local account'}
            onItemFollow={follow} onItemClick={({ detail }) => {
              const [k, v] = detail.id.split(':');
              if (k === 'theme') setTheme(v);
              if (k === 'density') setDensity(v);
              if (k === 'help') setShowHelp(true);
              if (k === 'about') setAbout(true);
            }} items={[
                { id: 'account', text: account ? user + ' @ ' + formatAccount(account) : 'Account ID unavailable', disabled: true },
                { id: 'help', text: 'Console help' }, { id: 'about', text: 'About' },
                { id: 'endpoint', text: `Endpoint: ${health?.endpoint ?? '-'}`, disabled: true },
                {
                  id: 'visual', text: 'Visual mode',
                  items: [
                    { id: 'theme:light', text: 'Light', itemType: 'checkbox', checked: theme === 'light' },
                    { id: 'theme:dark', text: 'Dark', itemType: 'checkbox', checked: theme === 'dark' },
                  ],
                },
                {
                  id: 'density', text: 'Density',
                  items: [
                    { id: 'density:comfortable', text: 'Comfortable', itemType: 'checkbox', checked: density === 'comfortable' },
                    { id: 'density:compact', text: 'Compact', itemType: 'checkbox', checked: density === 'compact' },
                  ],
                },
                { id: 'explorer', text: 'API Explorer', href: '/explorer' },
            ]}><span className="inline-details"><Glyph name="circle-user-round" size={19} /><span className="user-name">{user}</span></span></ButtonDropdown>
        </div>
      </header>
      <Modal visible={about} onDismiss={() => setAbout(false)} header="About EZTYN CONSOLE SIMULATOR" closeAriaLabel="Close">
        EZTYN CONSOLE SIMULATOR is an independent open-source application for local cloud emulation. It is not affiliated with, endorsed by, or sponsored by Amazon Web Services. All trademarks belong to their respective owners.
        <p><a href="/licenses.txt" target="_blank" rel="noreferrer">Software licenses and third-party notices</a></p>
      </Modal>
      <Modal visible={showConnection} onDismiss={() => setShowConnection(false)} header="Emulator connection" closeAriaLabel="Close">
        <KeyValuePairs columns={1} items={[
          { label: 'Status', value: !health ? 'Checking' : health.connected ? 'Connected' : 'Unreachable' },
          { label: 'Endpoint', value: health?.endpoint || 'Unavailable' },
          { label: 'Region', value: region },
          { label: 'Caller ARN', value: identity?.Arn ?? 'Unavailable' },
        ]} />
      </Modal>
      <div className={navOpen ? 'workspace expanded' : 'workspace collapsed'}>
        {navOpen && <button className="scrim" aria-label="Close sidebar" onClick={() => setNavOpen(false)} />}
        <WorkspaceNav service={service} links={nav} active={activeHref} expanded={navOpen}
          toggle={() => setNavOpen(v => !v)} about={() => setAbout(true)} help={() => {
            if (window.innerWidth <= 760) setNavOpen(false);
            setShowHelp(true);
          }} />
        <div className="canvas">
          <AppLayout
            headerSelector="#top-nav"
            toolsOpen={showHelp}
            onToolsChange={e => setShowHelp(e.detail.open)}
            tools={<HelpPanel header={<h2>{service?.name ?? 'Console help'}</h2>}>
              <p>{service?.description ?? 'Manage resources on your local emulator.'}</p>
              <h3>Find resources</h3>
              <p>Press Alt+S to search. Select a service, or enter a resource name or identifier and press Enter to search the selected region.</p>
              <h3>Favorites</h3>
              <p>Choose a star in All services or on a service page to pin a shortcut in the sidebar.</p>
              <h3>API Explorer</h3>
              <p>Choose an operation, review the request and execute it against the emulator. Some SDK operations are not implemented locally.</p>
            </HelpPanel>}
            notifications={<Flashbar items={flashes} stackItems />}
            breadcrumbs={breadcrumbs.length ? <div className="console-crumbs">
              <BreadcrumbGroup items={breadcrumbs} onFollow={follow} ariaLabel="Breadcrumbs" />
              {service && <Favorite service={service} />}
            </div> : undefined}
            navigationHide
            toolsHide={!showHelp}
            disableContentPaddings
            maxContentWidth={2400}
            splitPanelOpen={splitOpen}
            onSplitPanelToggle={({ detail }) => setSplitOpen(detail.open)}
            splitPanel={split && <SplitPanel header={split.header} hidePreferencesButton>{split.content}</SplitPanel>}
            content={
              <div className="page"><Routes>
                <Route path="/" element={<Home health={health} identity={identity} />} />
                <Route path="/resources" element={<Resources />} />
                <Route path="/services" element={<AllServices />} />
                <Route path="/explorer" element={<Explorer />} />
                {/* Bespoke pages; detail routes use a static middle segment so generic /:service/:resource pages of the same service still match. */}
                <Route path="/s3" element={<S3Buckets />} />
                <Route path="/s3/:bucket" element={<S3Bucket />} />
                <Route path="/lambda" element={<LambdaFunctions />} />
                <Route path="/lambda/functions/:name" element={<LambdaFunction />} />
                <Route path="/dynamodb" element={<DynamoTables />} />
                <Route path="/dynamodb/tables/:table" element={<DynamoTable />} />
                <Route path="/sqs" element={<SqsQueues />} />
                <Route path="/sqs/:name" element={<SqsQueue />} />
                <Route path="/sns" element={<SnsTopics />} />
                <Route path="/sns/topics/:name" element={<SnsTopic />} />
                <Route path="/iam" element={<Iam />} />
                <Route path="/logs" element={<LogGroups />} />
                <Route path="/logs/:group" element={<LogGroup />} />
                <Route path="/logs/:group/events" element={<LogEvents key={here} />} />
                <Route path="/logs-insights" element={<LogsInsights />} />
                <Route path="/ssm" element={<Parameters />} />
                <Route path="/secrets" element={<Secrets />} />
                <Route path="/:service" element={<ServiceLanding />} />
                <Route path="/:service/:resource" element={<ResourceList />} />
                <Route path="/:service/:resource/:id" element={<ResourceDetail />} />
                <Route path="*" element={<NotFound />} />
              </Routes></div>
            }
          />
        </div>
      </div>
    </>
  );
}
