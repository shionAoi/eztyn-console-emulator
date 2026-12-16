const KEY = 'recentServices';

export const recentServices = (): string[] => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; }
};

export function visitService(id: string) {
  const next = [id, ...recentServices().filter((x) => x !== id)].slice(0, 10);
  localStorage.setItem(KEY, JSON.stringify(next));
}
