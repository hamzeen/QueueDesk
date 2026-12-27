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
  const snapshot = signal<{ version: number } | null>(null);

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
        snapshot: { version, counters: [] },
        reinstatableTickets: ids.map(ticket),
      });
      fixture.detectChanges();
    }

    sessionRequest.flush({ role: 'ADMIN' });
    load(1, []);
    const panel = page.querySelector<HTMLDetailsElement>('aside details')!;
    const header = panel.querySelector('summary')!;
    expect(panel.open).toBe(false);
    expect(header.textContent).toContain('No eligible tickets');
    expect(header.querySelector('.ticket-count')?.textContent).toBe('0');

    snapshot.set({ version: 2 });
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
    snapshot.set({ version: 2 });
    fixture.detectChanges();
    http
      .expectOne('/api/admin/state')
      .flush({ snapshot: { version: 1, counters: [] }, reinstatableTickets: [] });
    fixture.detectChanges();
    http
      .expectOne('/api/admin/state')
      .flush({ snapshot: { version: 2, counters: [] }, reinstatableTickets: [] });
    fixture.detectChanges();
    expect(page.querySelector('.ticket-count')?.textContent).toBe('0');
  });

  it('removes expired tickets from the collapsed badge without opening the panel', () => {
    fixture.destroy();
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    try {
      createAdmin();
      sessionRequest.flush({ role: 'ADMIN' });
      http.expectOne('/api/admin/state').flush({
        snapshot: { counters: [] },
        reinstatableTickets: [
          {
            id: 1,
            ticketNumber: 'A001',
            reinstatableUntil: new Date(Date.now() + 1000).toISOString(),
          },
        ],
      });
      fixture.detectChanges();
      const panel = page.querySelector<HTMLDetailsElement>('aside details')!;
      expect(panel.querySelector('.ticket-count')?.textContent).toBe('1');
      vi.advanceTimersByTime(1000);
      fixture.detectChanges();
      expect(panel.open).toBe(false);
      expect(panel.querySelector('.ticket-count')?.textContent).toBe('0');
      expect(panel.querySelector('.ticket-row')).toBeNull();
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
        businessDate: '2026-03-07',
        waitingCount: 2,
        atCountersCount: 2,
        completedCount: 7,
        counters: [
          { id: 2, name: 'Desk', enabled: true, status: 'AVAILABLE' },
          { id: 3, name: 'Reception', enabled: true, status: 'SERVING', currentTicket: 'A001' },
          { id: 4, name: 'Lobby', enabled: false, status: 'CLOSED' },
          { id: 5, name: 'Help', enabled: true, status: 'CALLED', currentTicket: 'A002' },
        ],
      },
      reinstatableTickets: [],
    };
    http.expectOne('/api/admin/state').flush(state);
    fixture.detectChanges();
    return state;
  }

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
