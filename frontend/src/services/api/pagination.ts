import { extractApiArray } from "@/types/api";

interface PageMeta {
  page?: number;
  totalPages?: number;
  hasNextPage?: boolean;
}

export async function collectApiPages<T>(fetchPage: (page: number) => Promise<unknown>): Promise<T[]> {
  const records: T[] = [];
  const seen = new Set<string>();

  for (let page = 1; ; page += 1) {
    const payload = await fetchPage(page);
    const rows = extractApiArray<T>(payload);
    const meta = payload && typeof payload === "object"
      ? (payload as { meta?: PageMeta }).meta
      : undefined;

    if (meta?.page != null && meta.page !== page) {
      throw new Error("Unable to load all records: pagination did not advance.");
    }

    const previousCount = records.length;
    for (const row of rows) {
      const id = row && typeof row === "object" ? (row as { id?: unknown; Id?: unknown }).id ?? (row as { Id?: unknown }).Id : undefined;
      if (id != null) {
        const key = String(id);
        if (seen.has(key)) continue;
        seen.add(key);
      }
      records.push(row);
    }

    // Legacy unpaginated arrays/envelopes are complete without pagination metadata.
    const hasNextPage = meta?.hasNextPage ?? (typeof meta?.totalPages === "number" && page < meta.totalPages);
    if (page > 1 && rows.length > 0 && records.length === previousCount) {
      throw new Error("Unable to load all records: the server repeated a page.");
    }
    if (!hasNextPage) return records;
    if (rows.length === 0) {
      throw new Error("Unable to load all records: an expected page was empty.");
    }
  }
}
