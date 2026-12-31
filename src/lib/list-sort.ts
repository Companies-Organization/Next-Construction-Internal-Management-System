export interface SortRule {
  id: string;
  desc: boolean;
}

/** The phone sort menu: the same column goes ascending → descending → off. */
export function nextSorting(current: SortRule[], id: string): SortRule[] {
  const now = current[0];
  if (now?.id !== id) return [{ id, desc: false }];
  return now.desc ? [] : [{ id, desc: true }];
}
