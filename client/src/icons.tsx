import type { ReactNode } from 'react';
import { serviceById } from './catalog';
import { artwork } from './artwork';

export type GlyphName = keyof typeof artwork;
const categories: Record<string, GlyphName> = {
  Compute: 'cpu', Containers: 'container', Storage: 'hard-drive', Database: 'database',
  'Networking & Content Delivery': 'network', 'Application Integration': 'workflow',
  Analytics: 'chart-no-axes-column', 'Security, Identity, & Compliance': 'shield-check',
  'Management & Governance': 'sliders-horizontal', 'Developer Tools': 'code-xml',
  'Front-end Web & Mobile': 'smartphone', 'Machine Learning': 'brain',
  'Migration & Transfer': 'truck', 'Internet of Things': 'circuit-board',
  'Media Services': 'clapperboard', 'Cloud Financial Management': 'landmark',
};
const services: Record<string, GlyphName> = {
  s3: 'box', lambda: 'lambda', dynamodb: 'database', ec2: 'cpu', sqs: 'layers', sns: 'bell',
  iam: 'shield-check', cloudwatch: 'activity', secretsmanager: 'lock-keyhole', kms: 'key-round',
  states: 'workflow', eventbridge: 'radio-tower', ses: 'mail', efs: 'folder', backup: 'archive',
  vpc: 'network', route53: 'globe', ecs: 'boxes', rds: 'table-2', lightsail: 'server',
  pipes: 'cable', kinesis: 'radio', 'systems-manager': 'logs',
};
const categoryGlyph = (category: string): GlyphName => categories[category] ?? 'cloud';
const serviceGlyph = (id: string) => services[id] ?? categoryGlyph(serviceById(id)?.category ?? '');
const url = (name: GlyphName) => 'data:image/svg+xml,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#91919b" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${artwork[name]}</svg>`
);
export const serviceIconUrl = (id: string) => url(serviceGlyph(id));
export const categoryIconUrl = (category: string) => url(categoryGlyph(category));

export function Glyph({ name, size = 17 }: { name: GlyphName; size?: number }) {
  // Only static Lucide paths from the bundled artwork are used here.
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"
    dangerouslySetInnerHTML={{ __html: artwork[name] }} />;
}
export function ServiceIcon({ id, size = 20 }: { id: string; size?: number }) {
  return <Glyph name={serviceGlyph(id)} size={size} />;
}
export function CategoryIcon({ category, size = 20 }: { category: string; size?: number }) {
  return <Glyph name={categoryGlyph(category)} size={size} />;
}
export function WithIcon({ id, size = 20, children }: { id: string; size?: number; children: ReactNode }) {
  return <span className="inline-details"><ServiceIcon id={id} size={size} />{children}</span>;
}
