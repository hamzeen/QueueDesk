import { expect, test as base } from '@playwright/test';
import type { QueueSnapshot } from '../src/app/core/api/queue-state';

const categories = [
  { id: 1, name: 'General', permanent: true },
  { id: 2, name: 'Reports', permanent: false },
];
const snapshot: QueueSnapshot = {
  version: 1,
  businessDate: '2026-12-23',
  serverTime: '2026-12-23T12:00:00Z',
  categories,
  counters: categories.map(({ id }) => ({
    id,
    name: `Counter ${id}`,
    categoryId: id,
    enabled: true,
    status: 'AVAILABLE',
    currentTicket: null,
    callRevision: 0,
  })),
  waiting: [],
  waitingCount: 0,
  atCountersCount: 0,
  completedCount: 0,
};

const responses = new Map<string, unknown>([
  ['/api/queue/state', snapshot],
  ['/api/auth/session', { role: 'NONE' }],
  ['/api/auth/csrf', { token: 'test-only' }],
  ['/api/health', { status: 'UP', database: 'UP' }],
]);

export const test = base.extend({
  page: async ({ page, context, baseURL }, use) => {
    const unexpected: string[] = [];
    await context.route('**/*', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === baseURL && request.method() === 'GET') {
        if (responses.has(url.pathname))
          return route.fulfill({ json: responses.get(url.pathname) });
        if (!url.pathname.startsWith('/api/')) return route.continue();
      }
      unexpected.push(`${request.method()} ${url.origin}${url.pathname}`);
      await route.abort();
    });

    // A finite SSE response would close and put the kiosk into reconnecting state.
    await page.addInitScript((state) => {
      class QueueEvents extends EventTarget {
        constructor(url: string) {
          super();
          if (url !== '/api/queue/events') throw new Error('Unexpected event stream');
          queueMicrotask(() => {
            this.dispatchEvent(new MessageEvent('queue-state', { data: JSON.stringify(state) }));
          });
        }
        close() {}
      }
      Object.defineProperty(window, 'EventSource', { value: QueueEvents });
    }, snapshot);
    await use(page);
    expect(unexpected, 'Unexpected network requests').toEqual([]);
  },
});

export { expect };
