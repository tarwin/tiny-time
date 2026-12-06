import type { Catalog, CatalogClient, CatalogProject, CatalogTask } from '@shared/types.ts';

export interface Indexed extends Catalog {
  byClient: Record<number, CatalogClient>;
  byProject: Record<number, CatalogProject>;
  byTask: Record<number, CatalogTask>;
}
export function indexCatalog(cat: Catalog): Indexed {
  return {
    ...cat,
    byClient: Object.fromEntries(cat.clients.map((c) => [c.id, c])),
    byProject: Object.fromEntries(cat.projects.map((p) => [p.id, p])),
    byTask: Object.fromEntries(cat.tasks.map((t) => [t.id, t])),
  };
}

/** active projects under their client; an archived one only when it's the one chosen */
export function projectGroups(cat: Catalog, selected?: number | null) {
  const out: { client: CatalogClient; projects: CatalogProject[] }[] = [];
  for (const c of cat.clients) {
    const ps = cat.projects.filter((p) => p.client_id === c.id && (!p.archived || p.id === selected) && (!c.archived || p.id === selected));
    if (ps.length) out.push({ client: c, projects: ps });
  }
  return out;
}

/** the project's tasks; an archived one only when it's the one chosen */
export function tasksFor(cat: Catalog, projectId: number | null | undefined, selected?: number | null) {
  const p = cat.projects.find((x) => x.id === projectId);
  const ids = p ? p.task_ids : [];
  return cat.tasks.filter((t) => ids.includes(t.id) && (!t.archived || t.id === selected));
}
