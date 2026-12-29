import type { PageRecord } from "@/lib/types";

export interface PageTreeNode {
  page: PageRecord;
  children: PageTreeNode[];
}

/**
 * Splits pages into active and trashed lists.
 * Any page whose ancestor is trashed is hidden from activePages.
 */
export function partitionPages(allPages: PageRecord[]): {
  activePages: PageRecord[];
  trashedPages: PageRecord[];
} {
  const onlyPages = allPages.filter(
    (p) => p.kind === "page" || p.kind === "database"
  );
  const byId = new Map(onlyPages.map((p) => [p.id, p]));

  const hasTrashedAncestor = (page: PageRecord): boolean => {
    const seen = new Set<string>([page.id]);
    let currentParentId = page.parent_id;
    while (currentParentId) {
      if (seen.has(currentParentId)) return false;
      seen.add(currentParentId);
      const parent = byId.get(currentParentId);
      if (!parent) return true;
      if (parent.trashed_at !== null) return true;
      currentParentId = parent.parent_id;
    }
    return false;
  };

  const activePages: PageRecord[] = [];
  const trashedPages: PageRecord[] = [];

  for (const page of onlyPages) {
    if (page.trashed_at !== null) {
      trashedPages.push(page);
    } else if (!hasTrashedAncestor(page)) {
      activePages.push(page);
    }
  }

  return { activePages, trashedPages };
}

export function buildPageTree(activePages: PageRecord[]): PageTreeNode[] {
  const byParent = new Map<string | null, PageRecord[]>();

  for (const page of activePages) {
    const key = page.parent_id ?? null;
    const list = byParent.get(key) ?? [];
    list.push(page);
    byParent.set(key, list);
  }

  for (const list of byParent.values()) {
    list.sort((a, b) => {
      if (a.position !== b.position) return a.position - b.position;
      return a.created_at.localeCompare(b.created_at);
    });
  }

  const buildNodes = (parentId: string | null): PageTreeNode[] => {
    const children = byParent.get(parentId) ?? [];
    return children.map((page) => ({
      page,
      children: buildNodes(page.id),
    }));
  };

  return buildNodes(null);
}
