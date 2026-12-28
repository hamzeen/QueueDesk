import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { QueueStateService } from '../../core/api/queue-state';
import { Admin } from './admin';

describe('Admin', () => {
  let fixture: ComponentFixture<Admin>;
  let http: HttpTestingController;
  let sessionRequest: TestRequest;
  let page: HTMLElement;
  const snapshot = signal<{ version: number; counters: unknown[]; categories: unknown[] } | null>(
    null,
  );

  beforeEach(async () => {
    snapshot.set(null);
    await TestBed.configureTestingModule({
      imports: [Admin],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: QueueStateService,
          useValue: {
            snapshot,
            stale: signal(false),
            connect: () => undefined,
            disconnect: () => undefined,
            ensureCsrf: () => of('test-csrf'),
          },
        },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    createAdmin();
  });

  function createAdmin() {
    fixture = TestBed.createComponent(Admin);
    fixture.detectChanges();
    sessionRequest = http.expectOne('/api/auth/session');
    page = fixture.nativeElement;
  }

  afterEach(() => http.verify());

  it('keeps the eligible count visible and the full list expandable across queue updates', () => {
    const ticket = (id: number) => ({
      id,
      ticketNumber: 'A00' + id,
      counterName: 'Desk',
      reinstatableUntil: new Date(Date.now() + 60000).toISOString(),
    });
    function load(version: number, ids: number[]) {
      http.expectOne('/api/admin/state').flush({
        snapshot: {
          version,
          counters: [],
          categories: [{ id: 1, name: 'General', permanent: true }],
        },
        reinstatableTickets: ids.map(ticket),
      });
      fixture.detectChanges();
    }

    sessionRequest.flush({ role: 'ADMIN' });
    load(1, []);
    const panel = page.querySelector<HTMLDetailsElement>('.reinstate details')!;
    const header = panel.querySelector('summary')!;
    expect(panel.open).toBe(false);
    expect(header.textContent).toContain('No eligible tickets');
    expect(header.querySelector('.ticket-count')?.textContent).toBe('0');

    snapshot.set({
      version: 2,
      counters: [],
      categories: [{ id: 1, name: 'General', permanent: true }],
    });
    fixture.detectChanges();
    load(2, [1, 2, 3, 4]);
    expect(header.textContent).toContain('4 eligible tickets');
    expect(panel.open).toBe(false);
    header.click();
    expect(panel.open).toBe(true);
    expect(panel.querySelectorAll('.ticket-row')).toHaveLength(4);
    panel.querySelector('button')!.click();
    http.expectOne({ method: 'POST', url: '/api/admin/tickets/1/reinstate' }).flush({});
    load(3, [2]);
    expect(panel.open).toBe(true);
    expect(header.textContent).toContain('1 eligible ticket');
    expect(header.querySelector('.ticket-count')?.textContent).toBe('1');
    expect(panel.querySelector('.ticket-row')?.textContent).toContain('A002');
    header.click();
    expect(panel.open).toBe(false);
  });

  it('refreshes eligibility when a queue update arrives during the initial load', () => {
    sessionRequest.flush({ role: 'ADMIN' });
    snapshot.set({
      version: 2,
      counters: [],
      categories: [{ id: 1, name: 'General', permanent: true }],
    });
    fixture.detectChanges();
    http.expectOne('/api/admin/state').flush({
      snapshot: {
        version: 1,
        counters: [],
        categories: [{ id: 1, name: 'General', permanent: true }],
      },
      reinstatableTickets: [],
    });
    fixture.detectChanges();
    http.expectOne('/api/admin/state').flush({
      snapshot: {
        version: 2,
        counters: [],
        categories: [{ id: 1, name: 'General', permanent: true }],
      },
      reinstatableTickets: [],
    });
    fixture.detectChanges();
    expect(page.querySelector('.reinstate .ticket-count')?.textContent).toBe('0');
  });

  it('removes expired tickets from the collapsed badge without opening the panel', () => {
    fixture.destroy();
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    try {
      createAdmin();
      sessionRequest.flush({ role: 'ADMIN' });
      http.expectOne('/api/admin/state').flush({
        snapshot: { counters: [], categories: [{ id: 1, name: 'General', permanent: true }] },
        reinstatableTickets: [
          {
            id: 1,
            ticketNumber: 'A001',
            reinstatableUntil: new Date(Date.now() + 1000).toISOString(),
          },
        ],
      });
      fixture.detectChanges();
      const panel = page.querySelector<HTMLDetailsElement>('.reinstate details')!;
      expect(panel.querySelector('.ticket-count')?.textContent).toBe('1');
      vi.advanceTimersByTime(1000);
      fixture.detectChanges();
      expect(panel.open).toBe(false);
      expect(panel.querySelector('.ticket-count')?.textContent).toBe('0');
      expect(panel.querySelector('.ticket-row')).toBeNull();
      // Expiry can unblock removal of the last assigned counter without a queue event.
      http.expectOne('/api/admin/state').flush({
        snapshot: { counters: [], categories: [] },
        reinstatableTickets: [],
        removableCounterIds: [],
      });
    } finally {
      fixture.destroy();
      vi.useRealTimers();
    }
  });

  it('focuses the admin password once per visit and respects subsequent focus changes', () => {
    const password = page.querySelector('input[type="password"]')!;
    expect(document.activeElement).toBe(password);
    const toggle = page.querySelector<HTMLButtonElement>('button[aria-label="Show password"]')!;
    toggle.focus();
    sessionRequest.flush({ role: 'NONE' });
    fixture.detectChanges();
    expect(document.activeElement).toBe(toggle);

    fixture.destroy();
    const returning = TestBed.createComponent(Admin);
    returning.detectChanges();
    http.expectOne('/api/auth/session').flush({ role: 'NONE' });
    expect(document.activeElement).toBe(
      returning.nativeElement.querySelector('input[type="password"]'),
    );
  });

  it('lets the administrator show and hide their password', () => {
    sessionRequest.flush({ role: 'NONE' });
    expect(page.querySelector('h1')?.textContent).toContain('Admin sign in');
    const input = page.querySelector('input')!;
    expect(input.type).toBe('password');
    const toggle = page.querySelector<HTMLButtonElement>('button[aria-label="Show password"]')!;
    toggle.click();
    fixture.detectChanges();
    expect(input.type).toBe('text');
    expect(toggle.getAttribute('aria-label')).toBe('Hide password');
    toggle.click();
    fixture.detectChanges();
    expect(input.type).toBe('password');
  });

  it('shows an incorrect password inline and clears the error when the password changes', () => {
    sessionRequest.flush({ role: 'NONE' });
    const input = page.querySelector('input')!;
    input.value = 'incorrect';
    page.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    const request = http.expectOne({ method: 'POST', url: '/api/auth/admin/login' });
    expect(request.request.body).toEqual({ password: 'incorrect' });
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('test-csrf');
    request.flush({}, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();

    const error = page.querySelector('[role="alert"]');
    expect(error?.textContent).toContain('Incorrect password');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(error?.id);

    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(page.querySelector('[role="alert"]')).toBeNull();
  });

  function showCounters() {
    sessionRequest.flush({ role: 'ADMIN' });
    const state = {
      snapshot: {
        version: 1,
        categories: [
          { id: 1, name: 'General', permanent: true },
          { id: 2, name: 'Reports', permanent: false },
        ],
        businessDate: '2026-03-07',
        waitingCount: 2,
        atCountersCount: 2,
        completedCount: 7,
        counters: [
          { id: 2, name: 'Desk', enabled: true, status: 'AVAILABLE', categoryId: 1 },
          { id: 3, name: 'Reception', enabled: true, status: 'SERVING', currentTicket: 'A001' },
          { id: 4, name: 'Lobby', enabled: false, status: 'CLOSED' },
          { id: 5, name: 'Help', enabled: true, status: 'CALLED', currentTicket: 'A002' },
        ],
      },
      removableCounterIds: [4],
      reinstatableTickets: [],
    };
    http.expectOne('/api/admin/state').flush(state);
    fixture.detectChanges();
    return state;
  }

  it('locks busy assignments and restores the persisted service after rejection', () => {
    showCounters();
    const selects = page.querySelectorAll('select');
    expect(selects).toHaveLength(4);
    expect(selects[1].disabled).toBe(true);
    expect(selects[3].disabled).toBe(true);
    expect(selects[2].disabled).toBe(false);
    selects[0].value = '2';
    selects[0].dispatchEvent(new Event('change'));
    const save = http.expectOne('/api/admin/counters/2');
    expect(save.request.body).toEqual({ categoryId: 2 });
    save.flush({ message: 'Outstanding tickets' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(selects[0].value).toBe('1');
    expect(page.textContent).toContain('Outstanding tickets');
  });

  it('groups categories above reinstatement beside the dedicated counters section', () => {
    showCounters();
    const grid = page.querySelector('.admin-grid')!;
    expect(grid.querySelector(':scope > section app-counter-list')).toBeTruthy();
    expect(grid.querySelector(':scope > section app-admin-panel')).toBeNull();
    const headings = grid.querySelectorAll(':scope > aside summary strong');
    expect(Array.from(headings, (heading) => heading.textContent?.trim())).toEqual([
      'Queue categories',
      'Reinstate tickets',
    ]);
  });

  it('shows a collapsed category card and submits trimmed names', () => {
    const state = showCounters();
    const card = page.querySelector<HTMLDetailsElement>('.categories details')!;
    expect(card.open).toBe(false);
    expect(card.querySelector('summary')?.textContent).toContain('2 categories configured');
    card.querySelector('summary')!.click();
    expect(card.querySelectorAll('button[aria-label^="Remove"]')).toHaveLength(1);
    const field = card.querySelector('input')!;
    field.value = '  Lab  ';
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    card.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    const add = http.expectOne('/api/admin/categories');
    expect(add.request.body).toEqual({ name: 'Lab' });
    add.flush(state.snapshot);
    http.expectOne('/api/admin/state').flush(state);
    fixture.detectChanges();
    expect(field.value).toBe('');
  });

  function categoryDialog() {
    const modal = page.querySelector<HTMLDialogElement>('#remove-category')!;
    modal.showModal = () => (modal.open = true);
    modal.close = () => (modal.open = false);
    page.querySelector<HTMLButtonElement>('button[aria-label="Remove Reports"]')!.click();
    fixture.detectChanges();
    return modal;
  }

  it('locks assigned categories until every open and closed counter is reassigned', () => {
    const state = showCounters();
    const assignments: number[][] = [[2], [2, 4], [4], []];
    for (const [index, ids] of assignments.entries()) {
      const version = index + 2;
      const counters = state.snapshot.counters.map((c) => ({
        ...c,
        categoryId: ids.includes(c.id) ? 2 : 1,
      }));
      const next = { ...state.snapshot, version, counters };
      snapshot.set(next);
      fixture.detectChanges();
      const row = page.querySelectorAll('.category-row')[1];
      expect(row.textContent?.includes('Assigned')).toBe(ids.length > 0);
      expect(!!row.querySelector('button')).toBe(!ids.length);
      http.expectOne('/api/admin/state').flush({ ...state, snapshot: next });
      fixture.detectChanges();
    }
    http.expectNone('/api/admin/categories/2');
  });

  it('names the category, cancels without deleting and displays a conflict inside the dialog', () => {
    showCounters();
    const modal = categoryDialog();
    expect(modal.open).toBe(true);
    expect(modal.querySelector('h2')?.textContent).toContain('Reports');
    modal.querySelector<HTMLButtonElement>('button[type="button"]')!.click();
    expect(modal.open).toBe(false);
    http.expectNone('/api/admin/categories/2');
    categoryDialog();
    modal.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    http
      .expectOne({ method: 'DELETE', url: '/api/admin/categories/2' })
      .flush(
        { message: 'This category has outstanding tickets.' },
        { status: 409, statusText: 'Conflict' },
      );
    fixture.detectChanges();
    expect(modal.querySelector('[role="alert"]')?.textContent).toContain('outstanding tickets');
    expect(modal.open).toBe(true);
  });

  it('blocks removal when a counter is assigned during confirmation', () => {
    const state = showCounters();
    const modal = categoryDialog();
    const counters = state.snapshot.counters.map((c) => ({ ...c, categoryId: 2 }));
    const next = { ...state.snapshot, version: 2, counters };
    snapshot.set(next);
    fixture.detectChanges();
    const submit = modal.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(submit.disabled).toBe(true);
    modal.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    http.expectNone('/api/admin/categories/2');
    http.expectOne('/api/admin/state').flush({ ...state, snapshot: next });
  });

  it('keeps General visible in the category card and counter dropdowns after removal', () => {
    const state = showCounters();
    const modal = categoryDialog();
    modal.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    state.snapshot.categories = state.snapshot.categories.slice(0, 1);
    http.expectOne({ method: 'DELETE', url: '/api/admin/categories/2' }).flush(state.snapshot);
    http.expectOne('/api/admin/state').flush(state);
    fixture.detectChanges();
    expect(modal.open).toBe(false);
    expect(page.querySelector('.categories details summary')?.textContent).toContain(
      '1 category configured',
    );
    expect(page.querySelector('select')?.options.length).toBe(1);
    expect(page.querySelector('select')?.value).toBe('1');
    expect(page.querySelector('.category-row button')).toBeNull();
  });

  function removalAction(name: string) {
    button('Actions for ' + name).click();
    fixture.detectChanges();
    return page.querySelector<HTMLButtonElement>(
      'button[aria-label="Remove counter ' + name + '"]',
    );
  }

  function removalDialog() {
    const modal = page.querySelector<HTMLDialogElement>('#remove-counter')!;
    modal.showModal = () => (modal.open = true);
    modal.close = () => (modal.open = false);
    return modal;
  }

  it('only offers Remove counter on an eligible closed desk', () => {
    const state = showCounters();
    for (const desk of state.snapshot.counters) {
      const action = removalAction(desk.name);
      if (desk.id === 4) expect(action?.textContent).toContain('Remove counter');
      else expect(action).toBeNull();
    }
    const closed = state.snapshot.counters[2];
    const only = { ...state.snapshot, version: 2, counters: [closed] };
    snapshot.set(only);
    fixture.detectChanges();
    http.expectOne('/api/admin/state').flush({ ...state, snapshot: only, removableCounterIds: [] });
    fixture.detectChanges();
    expect(page.querySelector('.delete-counter')).toBeNull();
    http.expectNone('/api/admin/counters/4');
  });

  it('confirms by name, cancels without HTTP, and removes only the intended counter', () => {
    const state = showCounters();
    const modal = removalDialog();
    removalAction('Lobby')!.click();
    fixture.detectChanges();
    expect(modal.open).toBe(true);
    expect(modal.querySelector('h2')?.textContent?.trim()).toBe('Remove Lobby?');
    expect(modal.textContent).toContain('Historical ticket records will be preserved.');
    modal.querySelector<HTMLButtonElement>('button[type="button"]')!.click();
    fixture.detectChanges();
    expect(modal.open).toBe(false);
    http.expectNone('/api/admin/counters/4');
    removalAction('Lobby')!.click();
    fixture.detectChanges();
    modal.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const req = http.expectOne({ method: 'DELETE', url: '/api/admin/counters/4' });
    expect(req.request.headers.get('X-XSRF-TOKEN')).toBe('test-csrf');
    state.snapshot.counters.splice(2, 1);
    state.removableCounterIds = [];
    req.flush(state.snapshot);
    http.expectOne('/api/admin/state').flush(state);
    fixture.detectChanges();
    expect(modal.open).toBe(false);
    expect(page.querySelector('a[href="/counter/4"]')).toBeNull();
  });

  it('blocks confirmation if the counter opens in a second admin session', () => {
    const state = showCounters();
    const modal = removalDialog();
    removalAction('Lobby')!.click();
    fixture.detectChanges();
    const counters = state.snapshot.counters.map((c) =>
      c.id === 4 ? { ...c, enabled: true, status: 'AVAILABLE' } : c,
    );
    const next = { ...state.snapshot, version: 2, counters };
    snapshot.set(next);
    fixture.detectChanges();
    expect(modal.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
    expect(modal.textContent).toContain('no longer eligible');
    http.expectNone('/api/admin/counters/4');
    http.expectOne('/api/admin/state').flush({ ...state, snapshot: next, removableCounterIds: [] });
    fixture.detectChanges();
    expect(modal.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
  });

  it('uses a newer public snapshot immediately while the private admin request is pending', () => {
    const state = showCounters();
    const initial = { ...state.snapshot, version: 1 };
    const latest = { ...initial, version: 3, counters: initial.counters.slice(0, 1) };
    snapshot.set(latest);
    fixture.detectChanges();
    expect(page.querySelectorAll('.counter-row')).toHaveLength(1);
    expect(page.textContent).not.toContain(initial.counters[1].name);
    http.expectOne('/api/admin/state').flush({ ...state, snapshot: latest });
    fixture.detectChanges();

    const stale = TestBed.inject(QueueStateService).stale;
    stale.set(true);
    fixture.detectChanges();
    stale.set(false);
    fixture.detectChanges();
    http.expectOne('/api/admin/state').flush({ ...state, snapshot: latest });
    fixture.detectChanges();
    expect(page.querySelectorAll('.counter-row')).toHaveLength(1);
  });

  it('shows a protected-category error and keeps the counter if deletion is rejected', () => {
    showCounters();
    const modal = removalDialog();
    removalAction('Lobby')!.click();
    fixture.detectChanges();
    modal.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    http
      .expectOne({ method: 'DELETE', url: '/api/admin/counters/4' })
      .flush(
        { message: 'This category has outstanding tickets.' },
        { status: 409, statusText: 'Conflict' },
      );
    fixture.detectChanges();
    expect(modal.querySelector('[role="alert"]')?.textContent).toContain('outstanding tickets');
    expect(page.querySelector('a[href="/counter/4"]')).toBeTruthy();
    expect(modal.querySelector<HTMLButtonElement>('button[type="button"]')!.disabled).toBe(false);
  });

  it('keeps the same assignment after a full admin reload', () => {
    const saved = showCounters();
    const desk = saved.snapshot.counters[0];
    const service = () => page.querySelector<HTMLSelectElement>('select')!;
    service().value = '2';
    service().dispatchEvent(new Event('change'));
    const request = http.expectOne({ method: 'PATCH', url: '/api/admin/counters/' + desk.id });
    desk.categoryId = 2;
    request.flush(saved.snapshot);
    http.expectOne('/api/admin/state').flush(saved);
    fixture.detectChanges();
    expect(service().value).toBe('2');
    fixture.destroy();
    createAdmin();
    sessionRequest.flush({ role: 'ADMIN' });
    http.expectOne('/api/admin/state').flush(saved);
    fixture.detectChanges();
    expect(service().value).toBe('2');
  });

  function button(label: string) {
    return page.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
  }

  function dialog() {
    // The test DOM lacks native modal methods.
    const modal = page.querySelector('dialog')!;
    modal.showModal = () => (modal.open = true);
    modal.close = () => (modal.open = false);
    return modal;
  }

  it('lets staff draft a new counter during a toggle but waits to submit it', () => {
    const state = showCounters();
    const modal = dialog();
    const add = page.querySelector<HTMLButtonElement>('.add-counter')!;
    page.querySelector<HTMLButtonElement>('[role="switch"]')!.click();
    const toggle = http.expectOne({ method: 'PATCH', url: '/api/admin/counters/2' });
    fixture.detectChanges();
    expect(add.disabled).toBe(false);
    add.click();
    fixture.detectChanges();
    expect(modal.open).toBe(true);
    const input = modal.querySelector('input')!;
    expect(input.disabled).toBe(false);
    input.value = 'New desk';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const submit = modal.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(submit.disabled).toBe(true);
    submit.click();
    http.expectNone('/api/admin/counters');

    toggle.flush({});
    http.expectOne('/api/admin/state').flush(state);
    fixture.detectChanges();
    expect(modal.open).toBe(true);
    expect(input.value).toBe('New desk');
    expect(submit.disabled).toBe(false);
  });

  it('shows the business date and four queue totals, excluding called tickets from serving', () => {
    showCounters();
    expect(page.querySelector('.admin-heading .eyebrow')?.textContent?.trim()).toBe(
      '07/03/2026 · General service',
    );
    expect(page.querySelector('.open-badge')).toBeNull();
    const stats = Array.from(page.querySelectorAll('.summary > div'), (stat) => [
      stat.querySelector('dt')?.textContent,
      stat.querySelector('dd')?.textContent?.trim(),
    ]);
    expect(stats).toEqual([
      ['Open counters', '3 / 4'],
      ['Waiting', '2'],
      ['Serving now', '1'],
      ['Served today', '7'],
    ]);
  });

  it('locks called and serving counters while allowing available and closed switches', () => {
    const state = showCounters();
    const openCount = () => page.querySelector('.summary dd')?.textContent?.trim();
    expect(openCount()).toBe('3 / 4');
    const [desk, reception, lobby, help] =
      page.querySelectorAll<HTMLButtonElement>('[role="switch"]');
    expect(desk.getAttribute('aria-label')).toBe('Desk enabled');
    expect(desk.getAttribute('aria-checked')).toBe('true');
    expect(lobby.getAttribute('aria-label')).toBe('Lobby enabled');
    expect(lobby.getAttribute('aria-checked')).toBe('false');
    for (const control of [reception, help]) {
      expect(control.disabled).toBe(true);
      expect(control.getAttribute('aria-checked')).toBe('true');
      expect(control.title).toContain('busy');
      expect(control.parentElement?.querySelector('.lock')).toBeTruthy();
      control.click();
    }
    expect(page.textContent).toContain('Ticket A001');
    expect(page.textContent).toContain('Ticket A002');
    lobby.click();
    const enable = http.expectOne('/api/admin/counters/4');
    expect(enable.request.body.enabled).toBe(true);
    enable.flush({});
    state.snapshot.counters[2].enabled = true;
    state.snapshot.counters[2].status = 'AVAILABLE';
    http.expectOne('/api/admin/state').flush(state);
    fixture.detectChanges();
    expect(openCount()).toBe('4 / 4');
    desk.click();
    const request = http.expectOne('/api/admin/counters/2');
    expect(request.request.body.enabled).toBe(false);
    request.flush({});
    state.snapshot.counters[0].enabled = false;
    state.snapshot.counters[0].status = 'CLOSED';
    http.expectOne('/api/admin/state').flush(state);
    fixture.detectChanges();
    expect(openCount()).toBe('3 / 4');
  });

  it('links names to staff terminals and discloses the matching public display', () => {
    showCounters();
    const desk = page.querySelector<HTMLAnchorElement>('a[href="/counter/2"]')!;
    expect(desk.textContent?.trim()).toBe('Desk');
    expect(desk.target).toBe('');
    const trigger = button('Actions for Lobby');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    trigger.click();
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const display = page.querySelector<HTMLAnchorElement>('a[target="_blank"]')!;
    expect(display.getAttribute('href')).toBe('/display/4');
    expect(display.rel).toContain('noopener');
    expect(display.getAttribute('aria-label')).toContain('Open display for Lobby');
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
    trigger.click();
    fixture.detectChanges();
    page.click();
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('disables the switches when the queue connection goes stale', () => {
    showCounters();
    TestBed.inject(QueueStateService).stale.set(true);
    fixture.detectChanges();
    for (const control of page.querySelectorAll<HTMLButtonElement>('[role="switch"]')) {
      expect(control.disabled).toBe(true);
    }
  });

  it('discards the rename draft when cancelled and opens a blank add form', () => {
    showCounters();
    const modal = dialog();
    button('Actions for Desk').click();
    fixture.detectChanges();
    button('Rename Desk').click();
    fixture.detectChanges();
    modal.querySelector<HTMLButtonElement>('button[type="button"]')!.click();
    expect(modal.open).toBe(false);
    page.querySelector<HTMLButtonElement>('.add-counter')!.click();
    fixture.detectChanges();
    expect(modal.querySelector('input')?.value).toBe('');
  });

  it('renames the chosen counter from the actions menu', () => {
    const state = showCounters();
    const modal = dialog();
    button('Actions for Lobby').click();
    fixture.detectChanges();
    button('Rename Lobby').click();
    fixture.detectChanges();
    expect(modal.open).toBe(true);
    const input = modal.querySelector('input')!;
    expect(input.value).toBe('Lobby');
    input.value = 'Reception desk';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    modal.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const request = http.expectOne({ method: 'PATCH', url: '/api/admin/counters/4' });
    expect(request.request.body.name).toBe('Reception desk');
    request.flush({});
    http.expectOne('/api/admin/state').flush(state);
    fixture.detectChanges();
    expect(modal.open).toBe(false);
  });

  it('validates the add dialog and keeps the draft on a failed request', () => {
    const state = showCounters();
    const modal = dialog();
    const add = page.querySelector<HTMLButtonElement>('.add-counter')!;
    expect(modal.open).toBe(false);
    add.click();
    fixture.detectChanges();
    expect(modal.open).toBe(true);
    const input = modal.querySelector('input')!;
    const save = modal.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(input.maxLength).toBe(80);
    expect(save.disabled).toBe(true);
    input.value = '  Entrance  ';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    save.click();
    http
      .expectOne({ method: 'POST', url: '/api/admin/counters' })
      .flush({ message: 'Name already used' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(modal.open).toBe(true);
    expect(modal.textContent).toContain('Name already used');
    expect(input.value).toBe('  Entrance  ');
    save.click();
    const addRequest = http.expectOne({ method: 'POST', url: '/api/admin/counters' });
    expect(addRequest.request.body).toEqual({ name: 'Entrance' });
    addRequest.flush({});
    http.expectOne('/api/admin/state').flush(state);
    fixture.detectChanges();
    expect(modal.open).toBe(false);
  });
});
