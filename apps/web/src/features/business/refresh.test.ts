import { afterEach, expect, it, vi } from 'vitest';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { catalogRefreshResources, refreshBusinessQueries } from './refresh';
import { pendingIntents } from '../sales/data';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
const clients: QueryClient[] = [];
function setup(resource = 'stores', suffix = 'page=1') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  clients.push(client);
  const key = ['business', 'a', resource, suffix] as const;
  return { client, key };
}
function observe(
  client: QueryClient,
  key: readonly string[],
  respectsAbort = false,
  enabled = true,
) {
  const calls: {
    result: ReturnType<typeof deferred<string[]>>;
    signal: AbortSignal;
  }[] = [];
  const observer = new QueryObserver(client, {
    queryKey: key,
    enabled,
    queryFn: ({ signal }) => {
      const result = deferred<string[]>();
      calls.push({ result, signal });
      if (!respectsAbort) return result.promise;
      return new Promise<string[]>((resolve, reject) => {
        signal.addEventListener(
          'abort',
          () => reject(new DOMException('Aborted', 'AbortError')),
          { once: true },
        );
        void result.promise.then(resolve, reject);
      });
    },
  });
  const unsubscribe = observer.subscribe(() => {});
  return { observer, calls, unsubscribe };
}
afterEach(() => {
  clients.forEach((c) => c.clear());
  clients.length = 0;
  pendingIntents.clear();
});

it.each([true, false])(
  'fences an undefined-data read (transport respects abort: %s)',
  async (respectsAbort) => {
    const { client, key } = setup();
    const { calls, unsubscribe } = observe(client, key, respectsAbort);
    const done = refreshBusinessQueries(client, 'a', ['stores']);
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[0]!.signal.aborted).toBe(true);
    calls[1]!.result.resolve(['committed']);
    await done;
    calls[0]!.result.resolve(['obsolete']);
    await calls[0]!.result.promise;
    expect(client.getQueryData(key)).toEqual(['committed']);
    unsubscribe();
  },
);

it('refreshes cached data without touching session, Sales, another resource or tenant', async () => {
  const { client, key } = setup();
  client.setQueryData(key, ['old']);
  const others = [
    ['session'],
    ['business', 'b', 'stores', 'page=1'],
    ['business', 'a', 'categories', 'page=1'],
    ['business', 'a', 'sales', 'page=1'],
  ];
  for (const other of others)
    client.setQueryData(other, { marker: 'unchanged' });
  const intent = {
    key: 'same-intent',
    body: { storeId: 's', items: [{ productId: 'p', quantity: 1 }] },
  };
  pendingIntents.set('user:a', intent);
  const { calls, unsubscribe } = observe(client, key);
  const done = refreshBusinessQueries(client, 'a', ['stores']);
  await vi.waitFor(() => expect(calls).toHaveLength(2));
  calls[1]!.result.resolve(['old', 'committed']);
  await done;
  calls[0]!.result.resolve(['old']);
  await calls[0]!.result.promise;
  expect(client.getQueryData(key)).toEqual(['old', 'committed']);
  for (const other of others) {
    expect(client.getQueryData(other)).toEqual({ marker: 'unchanged' });
    expect(client.getQueryState(other)?.isInvalidated).toBe(false);
  }
  expect(pendingIntents.get('user:a')).toBe(intent);
  unsubscribe();
});

it('keeps the authoritative result of two mutations with overlapping refreshes', async () => {
  const { client, key } = setup();
  const { calls, unsubscribe } = observe(client, key);
  // A later mutation may cancel the earlier refresh. Observe its outcome without
  // treating cancellation as a committed-data result or an unhandled rejection.
  const first = refreshBusinessQueries(client, 'a', ['stores']).catch(
    (e) => e as unknown,
  );
  await vi.waitFor(() => expect(calls).toHaveLength(2));
  const second = refreshBusinessQueries(client, 'a', ['stores']);
  await vi.waitFor(() => expect(calls).toHaveLength(3));
  calls[2]!.result.resolve(['first', 'second']);
  await second;
  calls[1]!.result.resolve(['first']);
  calls[0]!.result.resolve([]);
  await Promise.all([
    first,
    calls[0]!.result.promise,
    calls[1]!.result.promise,
  ]);
  expect(client.getQueryData(key)).toEqual(['first', 'second']);
  unsubscribe();
});

it('invalidates inactive data and obtains a fresh result on remount', async () => {
  const { client, key } = setup();
  client.setQueryData(key, ['old']);
  const mounted = observe(client, key);
  mounted.unsubscribe();
  await refreshBusinessQueries(client, 'a', ['stores']);
  expect(mounted.calls).toHaveLength(1);
  expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  mounted.calls[0]!.result.resolve(['obsolete']);
  await mounted.calls[0]!.result.promise;
  const remounted = observe(client, key);
  remounted.calls[0]!.result.resolve(['committed']);
  await vi.waitFor(() =>
    expect(client.getQueryData(key)).toEqual(['committed']),
  );
  remounted.unsubscribe();
});

it('does not fetch disabled queries until the view is authorized and enabled', async () => {
  const { client, key } = setup();
  const mounted = observe(client, key, false, false);
  await refreshBusinessQueries(client, 'a', ['stores']);
  expect(mounted.calls).toHaveLength(0);
  expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  mounted.observer.setOptions({ ...mounted.observer.options, enabled: true });
  expect(mounted.calls).toHaveLength(1);
  mounted.calls[0]!.result.resolve(['authorized']);
  await vi.waitFor(() =>
    expect(client.getQueryData(key)).toEqual(['authorized']),
  );
  mounted.unsubscribe();
});

it('preserves server filtering and pagination instead of inserting a created row into every page', async () => {
  const { client, key } = setup(
    'stores',
    'page=2&pageSize=25&search=west&active=true',
  );
  const { calls, observer, unsubscribe } = observe(client, key);
  const done = refreshBusinessQueries(client, 'a', ['stores']);
  await vi.waitFor(() => expect(calls).toHaveLength(2));
  expect(observer.options.queryKey).toEqual(key);
  calls[1]!.result.resolve(['server-page-two']);
  await done;
  calls[0]!.result.resolve(['obsolete-page-two']);
  await calls[0]!.result.promise;
  expect(client.getQueryData(key)).toEqual(['server-page-two']);
  expect(client.getQueryCache().getAll()).toHaveLength(1);
  unsubscribe();
});

it('cannot recreate old tenant cache after the established switch cancellation and clear', async () => {
  const { client, key } = setup();
  const old = observe(client, key);
  old.unsubscribe();
  await client.cancelQueries();
  client.clear();
  const nextKey = ['business', 'b', 'stores', 'page=1'];
  client.setQueryData(nextKey, ['tenant-b']);
  await refreshBusinessQueries(client, 'a', ['stores']);
  old.calls[0]!.result.resolve(['tenant-a']);
  await old.calls[0]!.result.promise;
  expect(client.getQueryData(key)).toBeUndefined();
  expect(client.getQueryData(nextKey)).toEqual(['tenant-b']);
});

it.each(['categories', 'products', 'suppliers'] as const)(
  'refreshes the shared %s catalog pending-query path',
  async (kind) => {
    const { client, key } = setup(kind);
    const { calls, unsubscribe } = observe(client, key);
    const done = refreshBusinessQueries(
      client,
      'a',
      catalogRefreshResources[kind],
    );
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    calls[1]!.result.resolve(['committed']);
    await done;
    calls[0]!.result.resolve([]);
    await calls[0]!.result.promise;
    expect(client.getQueryData(key)).toEqual(['committed']);
    unsubscribe();
  },
);

it('refreshes supplier links without invalidating unrelated product or Sales views', async () => {
  const { client, key } = setup('products/p/suppliers');
  const { calls, unsubscribe } = observe(client, key);
  const unrelated = ['business', 'a', 'products/other/suppliers', 'page=1'];
  client.setQueryData(unrelated, ['other']);
  const done = refreshBusinessQueries(client, 'a', ['products/p/suppliers']);
  await vi.waitFor(() => expect(calls).toHaveLength(2));
  calls[1]!.result.resolve(['supplier']);
  await done;
  calls[0]!.result.resolve([]);
  await calls[0]!.result.promise;
  expect(client.getQueryData(key)).toEqual(['supplier']);
  expect(client.getQueryState(unrelated)?.isInvalidated).toBe(false);
  unsubscribe();
});
