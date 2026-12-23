export type Direction = 'left' | 'right' | 'up' | 'down';
export interface FocusItem { id: string; row: number; x: number }

export function nextFocus(items: FocusItem[], currentId: string, direction: Direction): string | null {
  const current = items.find(item => item.id === currentId);
  if (!current) return items[0]?.id ?? null;
  if (direction === 'left' || direction === 'right') {
    const row = items.filter(item => item.row === current.row).sort((a,b) => a.x-b.x);
    const index = row.findIndex(item => item.id === currentId);
    return row[index + (direction === 'left' ? -1 : 1)]?.id ?? null;
  }
  const rows = [...new Set(items.map(item => item.row))].sort((a,b) => a-b);
  const currentRow = rows.indexOf(current.row);
  const targetRow = rows[currentRow + (direction === 'up' ? -1 : 1)];
  if (targetRow === undefined) return null;
  return items.filter(item => item.row === targetRow)
    .sort((a,b) => Math.abs(a.x-current.x)-Math.abs(b.x-current.x))[0]?.id ?? null;
}

export function rovingTabIndices(ids: string[], activeId: string | null): Record<string, number> {
  const selected = ids.includes(activeId || '') ? activeId : ids[0];
  return Object.fromEntries(ids.map(id => [id, id === selected ? 0 : -1]));
}
