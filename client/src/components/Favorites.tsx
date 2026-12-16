import { createContext, ReactNode, useContext, useState } from 'react';
import Icon from '@cloudscape-design/components/icon';
import { serviceById, ServiceDef } from '../catalog';
import { toggleFavorite } from '../inventory';

const FavoriteContext = createContext<{ favorites: ServiceDef[]; toggle(id: string): void }>({ favorites: [], toggle() {} });
export const useFavorites = () => useContext(FavoriteContext);
const key = 'favoriteServices';

function load() {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(stored)) return [...new Set<string>(stored.filter(id => typeof id === 'string' && serviceById(id)))];
  } catch { /* Corrupt preferences should not prevent opening the console. */ }
  return [];
}

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState(load);
  const toggle = (id: string) => {
    const next = toggleFavorite(ids, id);
    setIds(next);
    localStorage.setItem(key, JSON.stringify(next));
  };
  return <FavoriteContext.Provider value={{ favorites: ids.map(id => serviceById(id)!), toggle }}>{children}</FavoriteContext.Provider>;
}

export function Favorite({ service }: { service: ServiceDef }) {
  const { favorites, toggle } = useFavorites();
  const active = favorites.includes(service);
  const label = active ? 'Remove ' + service.name + ' from favorites' : 'Add ' + service.name + ' to favorites';
  return <button type="button" className="favorite" aria-label={label} aria-pressed={active} title={label} onClick={() => toggle(service.id)}>
    <Icon name={active ? 'star-filled' : 'star'} />
  </button>;
}

