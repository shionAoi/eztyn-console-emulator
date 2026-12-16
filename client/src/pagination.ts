type Page = Record<string, unknown>;

function continuation(page: Page): Page | undefined {
  if (page.IsTruncated === false || page.Truncated === false) return;
  const pairs = [
    ['LastEvaluatedTableName', 'ExclusiveStartTableName'],
    ['LastEvaluatedBackupArn', 'ExclusiveStartBackupArn'],
    ['LastEvaluatedGlobalTableName', 'ExclusiveStartGlobalTableName'],
    ['LastEvaluatedStreamArn', 'ExclusiveStartStreamArn'],
    ['NextContinuationToken', 'ContinuationToken'], ['NextMarker', 'Marker'],
    ['NextToken', 'NextToken'], ['nextToken', 'nextToken'], ['Marker', 'Marker'],
    ['ContinuationToken', 'ContinuationToken'], ['position', 'position'],
    ['NextPageToken', 'PageToken'], ['nextPageToken', 'pageToken'],
    ['PaginationToken', 'PaginationToken'], ['NextPageMarker', 'PageMarker'],
  ];
  for (const [from, to] of pairs) {
    if (page[from]) return { [to]: page[from] };
  }
  if (page.IsTruncated || page.Truncated) throw new Error('Incomplete response: missing continuation token.');
}

/** Keep the original request intact on every page. Never report a partial result as a complete list. */
export async function collectPages<P extends Page, T>(
  request: (input: Page) => Promise<P>, input: Page, items: (page: P) => T[],
  cancelled?: () => boolean,
): Promise<T[]> {
  const rows: T[] = [];
  const seen = new Set<string>();
  let token: Page | undefined;
  do {
    if (cancelled?.()) throw new Error('Cancelled');
    const page = await request({ ...input, ...token });
    for (const item of items(page)) rows.push(item);
    token = continuation(page);
    if (!token) break;
    const key = JSON.stringify(token);
    if (seen.has(key)) throw new Error('The emulator repeated a pagination token.');
    if (seen.size >= 999) throw new Error('List exceeded 1,000 pages. Narrow the request in API Explorer.');
    seen.add(key);
  } while (token);
  return rows;
}

export function logCursor(page: Page, unfilteredStream: boolean, history: string[]) {
  const token = page[unfilteredStream ? 'nextBackwardToken' : 'nextToken'];
  return typeof token === 'string' && token && !history.includes(token) ? token : undefined;
}
