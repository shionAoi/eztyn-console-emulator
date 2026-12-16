import { Link, useLocation } from 'react-router-dom';
import { serviceById, serviceHome, type ServiceDef } from '../catalog';
import { Glyph, ServiceIcon, type GlyphName } from '../icons';
import { useFavorites } from './Favorites';

const tools: [string, string, GlyphName][] = [
  ['/', 'Dashboard', 'layout-dashboard'], ['/services', 'All services', 'grid-2x2'],
  ['/resources', 'Resource search', 'search'], ['/explorer', 'API Explorer', 'square-terminal'],
];
const shortcuts = ['s3', 'lambda', 'dynamodb', 'ec2', 'sqs', 'sns', 'iam', 'cloudwatch'];
const labels: Record<string, string> = { sqs: 'SQS', sns: 'SNS', kms: 'KMS' };
export const serviceLabel = (s: ServiceDef) => labels[s.id] ?? s.name;

interface Props {
  service?: ServiceDef;
  links: { href: string; text: string }[];
  active?: string;
  expanded: boolean;
  toggle(): void;
  about(): void;
  help(): void;
}

export function WorkspaceNav({ service, links, active, expanded, toggle, about, help }: Props) {
  const { favorites } = useFavorites();
  const { pathname } = useLocation();
  const shortcut = (s: ServiceDef) => <Link key={s.id} to={serviceHome(s)} title={s.name}
    aria-label={s.name} aria-current={s === service ? 'page' : undefined}>
    <ServiceIcon id={s.id} size={17} /><span>{serviceLabel(s)}</span>
  </Link>;
  return <nav id="workspace-nav" aria-label="Workspace">
    <div className="rail-heading"><span>Workspace</span>
      <button title={expanded ? 'Collapse sidebar' : 'Expand sidebar'} aria-expanded={expanded} onClick={toggle}>
        <Glyph name={expanded ? 'panel-left-close' : 'panel-left-open'} />
      </button>
    </div>
    {tools.map(([href, label, icon]) => <Link key={href} to={href} title={label} aria-label={label}
      aria-current={pathname === href ? 'page' : undefined}><Glyph name={icon} /><span>{label}</span></Link>)}
    {service && <section>
      <Link to={serviceHome(service)} title={service.name} aria-label={service.name}>
        <ServiceIcon id={service.id} size={17} /><strong>{serviceLabel(service)}</strong>
      </Link>
      {links.map(l => <Link key={l.href} to={l.href} title={l.text} aria-label={l.text}
        aria-current={l.href === active ? 'page' : undefined}><Glyph name="chevron-right" /><span>{l.text}</span></Link>)}
      <Link to={'/explorer?service=' + service.sdk} title="Service API Explorer" aria-label="Service API Explorer">
        <Glyph name="square-terminal" /><span>Service API Explorer</span>
      </Link>
    </section>}
    <section>
      <div className="rail-heading"><span>Favorites</span></div>
      {favorites.length ? favorites.map(shortcut) : <Link to="/services" title="Add favorites" aria-label="Add favorites">
        <Glyph name="star" /><span>Add favorites</span>
      </Link>}
    </section>
    {!service && <section>
      <div className="rail-heading"><span>Quick access</span></div>
      {shortcuts.map(id => shortcut(serviceById(id)!))}
    </section>}
    <section className="rail-bottom">
      <button title="Console help" onClick={help}><Glyph name="circle-user-round" /><span>Console help</span></button>
      <button title="About" onClick={about}><Glyph name="info" /><span>About</span></button>
    </section>
  </nav>;
}
