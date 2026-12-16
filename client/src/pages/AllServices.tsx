import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import TextFilter from '@cloudscape-design/components/text-filter';
import { CATALOG, CATEGORIES, serviceHome } from '../catalog';
import Toggle from '@cloudscape-design/components/toggle';
import { Favorite, useFavorites } from '../components/Favorites';
import { CategoryIcon, ServiceIcon } from '../icons';

export default function AllServices() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState('');
  const [onlyStarred, setOnlyStarred] = useState(false);
  const { favorites } = useFavorites();
  const q = filter.trim().toLowerCase();
  const matches = CATALOG.filter(s => !onlyStarred || favorites.includes(s)).filter((s) => !q || `${s.id} ${s.sdk} ${s.name} ${s.description} ${s.category}`.toLowerCase().includes(q));

  return (
    <ContentLayout header={<Header variant="h1" counter={`(${CATALOG.length})`} description="Find a local service by category. Use the star to pin it in the sidebar.">All services</Header>}>
      <SpaceBetween size="l">
        <TextFilter filteringText={filter} onChange={({ detail }) => setFilter(detail.filteringText)} filteringPlaceholder="Search services" countText={`${matches.length} matches`} />
        <Toggle checked={onlyStarred} onChange={({detail}) => setOnlyStarred(detail.checked)}>Favorites only ({favorites.length})</Toggle>
        {CATEGORIES.map((cat) => {
          const services = matches.filter((s) => s.category === cat).sort((a, b) => a.name.localeCompare(b.name));
          if (!services.length) return null;
          return (
            <Container key={cat} header={<Header variant="h2" counter={`(${services.length})`}><span style={{ display: 'inline-flex', gap: 10, alignItems: 'center' }}><CategoryIcon category={cat} size={28} />{cat}</span></Header>}>
              <ColumnLayout columns={3} variant="text-grid" minColumnWidth={220}>
                {services.map((s) => (
                  <div key={s.id} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                    <Favorite service={s} />
                    <ServiceIcon id={s.id} size={32} />
                    <SpaceBetween size="xxxs">
                      <Link href={serviceHome(s)} onFollow={(e) => { e.preventDefault(); navigate(serviceHome(s)); }}>{s.name}</Link>
                      <Box variant="small">{s.description}</Box>
                    </SpaceBetween>
                  </div>
                ))}
              </ColumnLayout>
            </Container>
          );
        })}
        {!matches.length && <Box textAlign="center" color="inherit"><b>No services match "{filter}"</b></Box>}
      </SpaceBetween>
    </ContentLayout>
  );
}
