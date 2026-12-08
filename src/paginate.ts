import { PawPlacerInputError } from "./errors";
import { attachMeta, responseMeta } from "./response-meta";
import type { PaginatedResponse } from "./types";

interface PageParams {
  limit?: number;
  offset?: number;
  cursor?: string;
}

type ListPage<T> = (params: PageParams) => Promise<PaginatedResponse<T>>;

async function* items<T>(
  list: ListPage<T>,
  params: PageParams,
): AsyncGenerator<T> {
  let cursor: string | undefined;
  do {
    const page = await list({ ...params, cursor });
    const meta = responseMeta(page);
    for (const item of page.data) yield attachMeta(item, meta);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
}

export function paginate<T>(
  method: string,
  list: ListPage<T>,
  params: PageParams = {},
): AsyncGenerator<T> {
  if (params.offset !== undefined || params.cursor !== undefined) {
    throw new PawPlacerInputError(
      `${method} pages by itself: leave out offset and cursor.`,
    );
  }
  return items(list, { ...params, limit: params.limit ?? 100 });
}
