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

  it('signs out using the accessible icon-only header button', () => {
    sessionRequest.flush({ role: 'ADMIN' });
    http
      .expectOne('/api/admin/state')
      .flush({ snapshot: { counters: [] }, reinstatableTickets: [] });
    fixture.detectChanges();

    const button = page.querySelector<HTMLButtonElement>('.admin-heading button')!;
    expect(button.textContent?.trim()).toBe('');
    expect(button.getAttribute('aria-label')).toBe('Sign out');
    expect(button.title).toBe('Sign out');
    expect(button.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
    button.click();
    http.expectOne({ method: 'POST', url: '/api/auth/logout' }).flush(null);
    fixture.detectChanges();
    expect(page.querySelector('app-sign-in')).toBeTruthy();
    expect(document.activeElement).toBe(page.querySelector('input[type="password"]'));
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

  it('distinguishes disable and enable icons and explains busy counters', () => {
    sessionRequest.flush({ role: 'ADMIN' });
    const state = {
      snapshot: {
        counters: [
          { id: 2, name: 'Desk', enabled: true, status: 'AVAILABLE' },
          { id: 3, name: 'Reception', enabled: true, status: 'SERVING' },
          { id: 4, name: 'Lobby', enabled: false, status: 'CLOSED' },
        ],
      },
      reinstatableTickets: [],
    };
    http.expectOne('/api/admin/state').flush(state);
    fixture.detectChanges();

    const status = page.querySelector<HTMLElement>('.admin-heading [role="status"]')!;
    expect(status.previousElementSibling?.textContent).toBe('Today · General service');
    expect(status?.title).toBe('2 open counters');
    expect(status.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
    expect(status.textContent?.trim()).toBe('2 open counters');
    const [desk, reception, lobby] = page.querySelectorAll<HTMLButtonElement>(
      '.counter-row button:last-child',
    );
    expect(desk.getAttribute('aria-label')).toBe('Disable Desk');
    expect(desk.querySelector('svg')).toBeTruthy();
    expect(reception.disabled).toBe(true);
    expect(reception.title).toContain('busy');
    expect(reception.getAttribute('aria-label')).toBe(reception.title);
    expect(lobby.getAttribute('aria-label')).toBe('Enable Lobby');
    expect(lobby.title).toBe('Enable Lobby');
    expect(lobby.querySelector('svg')).toBeTruthy();
    expect(lobby.querySelector('path')?.getAttribute('d')).not.toBe(
      desk.querySelector('path')?.getAttribute('d'),
    );
    reception.click();
    lobby.click();
    const enable = http.expectOne('/api/admin/counters/4');
    expect(enable.request.body.enabled).toBe(true);
    enable.flush({});
    state.snapshot.counters[2].enabled = true;
    state.snapshot.counters[2].status = 'AVAILABLE';
    http.expectOne('/api/admin/state').flush(state);
    fixture.detectChanges();
    expect(status.title).toBe('3 open counters');
    desk.click();
    const request = http.expectOne('/api/admin/counters/2');
    expect(request.request.body.enabled).toBe(false);
    request.flush({});
    state.snapshot.counters[0].enabled = false;
    state.snapshot.counters[0].status = 'CLOSED';
    http.expectOne('/api/admin/state').flush(state);
    fixture.detectChanges();
    expect(status.title).toBe('2 open counters');
  });

  it('opens and saves the selected counter using its rename icon', () => {
    sessionRequest.flush({ role: 'ADMIN' });
    const counters = [
      { id: 2, name: 'Desk', enabled: true, status: 'AVAILABLE' },
      { id: 7, name: 'Lobby', enabled: false, status: 'CLOSED' },
    ];
    const state = { snapshot: { counters }, reinstatableTickets: [] };
    http.expectOne('/api/admin/state').flush(state);
    fixture.detectChanges();

    const rename = page.querySelector<HTMLButtonElement>('button[aria-label="Rename Lobby"]');
    const icon = rename?.querySelector('svg');
    expect(icon?.getAttribute('width')).toBe('23.4');
    expect(icon?.getAttribute('height')).toBe('23.4');
    expect(icon?.getAttribute('stroke-width')).toBe('1.4');
    expect(rename?.title).toBe('Rename Lobby');
    rename!.click();
    fixture.detectChanges();
    const input = page.querySelector<HTMLInputElement>('.counter-row input')!;
    expect(input.value).toBe('Lobby');
    input.value = 'Reception';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    page.querySelector<HTMLButtonElement>('.counter-row:has(input) button')!.click();
    const request = http.expectOne({ method: 'PATCH', url: '/api/admin/counters/7' });
    expect(request.request.body.name).toBe('Reception');
    request.flush({});
    counters[1].name = 'Reception';
    http.expectOne('/api/admin/state').flush(state);
    fixture.detectChanges();
    expect(page.querySelector('button[aria-label="Rename Reception"]')).toBeTruthy();
  });

  it('links each managed counter to its own display in a new tab', () => {
    sessionRequest.flush({ role: 'ADMIN' });
    http.expectOne('/api/admin/state').flush({
      snapshot: {
        counters: [
          { id: 2, name: 'Counter 2', enabled: true, status: 'AVAILABLE', currentTicket: null },
          {
            id: 7,
            name: 'Information desk',
            enabled: false,
            status: 'CLOSED',
            currentTicket: null,
          },
        ],
        waitingCount: 0,
        atCountersCount: 0,
        completedCount: 0,
      },
      reinstatableTickets: [],
    });
    fixture.detectChanges();

    const links = page.querySelectorAll<HTMLAnchorElement>(
      'section[aria-labelledby="counters-title"] a',
    );
    expect(Array.from(links, (link) => link.getAttribute('href'))).toEqual([
      '/display/2',
      '/display/7',
    ]);
    expect(Array.from(links, (link) => link.target)).toEqual(['_blank', '_blank']);
    expect(Array.from(links, (link) => link.getAttribute('aria-label'))).toEqual([
      'Open display for Counter 2 (opens in a new tab)',
      'Open display for Information desk (opens in a new tab)',
    ]);
  });
});
