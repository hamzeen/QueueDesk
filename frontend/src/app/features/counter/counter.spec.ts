import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  ParamMap,
  Router,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { vi } from 'vitest';

import { QueueStateService } from '../../core/api/queue-state';
import { Counter } from './counter';

describe('Counter', () => {
  let fixture: ComponentFixture<Counter>;
  let http: HttpTestingController;
  let session: TestRequest;
  const snapshot = signal<{
    version?: number;
    businessDate?: string;
    waitingCount?: number;
    waiting?: { ticketNumber: string; categoryId: number }[];
    counters: {
      id: number;
      name: string;
      enabled?: boolean;
      status?: string;
      currentTicket?: string | null;
      categoryId?: number;
    }[];
  } | null>(null);
  let params: BehaviorSubject<ParamMap>;

  beforeEach(async () => {
    snapshot.set(null);
    params = new BehaviorSubject(convertToParamMap({ id: '1' }));
    await TestBed.configureTestingModule({
      imports: [Counter],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: QueueStateService,
          useValue: {
            snapshot,
            stale: signal(false),
            connected: signal(true),
            connect: () => undefined,
            disconnect: () => undefined,
            ensureCsrf: () => of('test-csrf'),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: params.value },
            paramMap: params,
          },
        },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Counter);
    fixture.detectChanges();
    session = http.expectOne('/api/auth/session');
  });

  afterEach(() => http.verify());

  it('signs an operator in through the shared form and opens the requested counter', () => {
    session.flush({ role: 'NONE' });
    const page: HTMLElement = fixture.nativeElement;
    expect(page.querySelector('h1')?.textContent).toContain('Staff sign in');
    page.querySelector('input')!.value = 'test-operator-secret';
    page.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    const request = http.expectOne({ method: 'POST', url: '/api/auth/operator/login' });
    expect(request.request.body).toEqual({ secret: 'test-operator-secret' });
    request.flush({ role: 'OPERATOR' });
    http.expectOne('/api/counters/1/current').flush({
      id: 1,
      name: 'Counter 1',
      enabled: true,
      status: 'AVAILABLE',
      waitingCount: 0,
    });
    fixture.detectChanges();
    expect(page.querySelector('form')).toBeNull();
    expect(page.querySelector('h1')?.textContent).toContain('Counter 1');
  });

  it('redirects a signed-out visitor only after a fresh snapshot confirms absence', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    session.flush({ role: 'NONE' });
    fixture.detectChanges();
    expect(navigate).not.toHaveBeenCalled();
    const stale = TestBed.inject(QueueStateService).stale;
    stale.set(true);
    snapshot.set({ counters: [] });
    fixture.detectChanges();
    expect(navigate).not.toHaveBeenCalled();
    stale.set(false);
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/kiosk'], { replaceUrl: true });
  });

  it('redirects malformed IDs before requesting private details', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    params.next(convertToParamMap({ id: '1e0' }));
    session.flush({ role: 'OPERATOR' });
    fixture.detectChanges();
    http.expectNone('/api/counters/1/current');
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/kiosk'], { replaceUrl: true });
  });

  it('redirects on a counter lookup 404 before the public snapshot arrives', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    params.next(convertToParamMap({ id: '4' }));
    session.flush({ role: 'OPERATOR' });
    http
      .expectOne('/api/counters/4/current')
      .flush(
        { code: 'COUNTER_NOT_FOUND', message: 'Counter not found.' },
        { status: 404, statusText: 'Not Found' },
      );
    fixture.detectChanges();

    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/kiosk'], { replaceUrl: true });
  });

  it('disables calling when the live queue empties and enables it when a ticket arrives', () => {
    const desk = { id: 1, name: 'Counter 1', enabled: true, status: 'AVAILABLE', categoryId: 1 };
    session.flush({ role: 'OPERATOR' });
    http.expectOne('/api/counters/1/current').flush({ ...desk, waitingCount: 1 });
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    const call = page.querySelector<HTMLButtonElement>('.current button')!;
    expect(call.disabled).toBe(true);

    const empty = { counters: [desk], waitingCount: 0, waiting: [] };
    const other = { ticketNumber: 'A002', categoryId: 2 };
    snapshot.set({ counters: [desk], waitingCount: 1, waiting: [other] });
    fixture.detectChanges();
    expect(call.disabled).toBe(true);
    expect(page.textContent).not.toContain('A002');
    const waiting = {
      counters: [desk],
      waitingCount: 2,
      waiting: [other, { ticketNumber: 'A001', categoryId: 1 }],
    };
    snapshot.set(waiting);
    fixture.detectChanges();
    expect(call.disabled).toBe(false);
    snapshot.set(empty);
    fixture.detectChanges();
    expect(call.disabled).toBe(true);
    call.click();
    http.expectNone('/api/counters/1/call-next');

    snapshot.set(waiting);
    fixture.detectChanges();
    call.click();
    const request = http.expectOne({ method: 'POST', url: '/api/counters/1/call-next' });
    fixture.detectChanges();
    expect(call.disabled).toBe(true);
    request.flush({});
    http.expectOne('/api/counters/1/current').flush({ ...desk, waitingCount: 0 });
    fixture.detectChanges();
    expect(call.disabled).toBe(false);
  });

  it('selects a directly opened counter when its options arrive later', () => {
    params.next(convertToParamMap({ id: '3' }));
    session.flush({ role: 'OPERATOR' });
    http.expectOne('/api/counters/3/current').flush({
      id: 3,
      name: 'Counter 3',
      enabled: true,
      status: 'AVAILABLE',
      waitingCount: 0,
    });
    fixture.detectChanges();
    snapshot.set({
      waiting: [],
      counters: [
        { id: 1, name: 'Counter 1' },
        { id: 3, name: 'Counter 3' },
      ],
    });
    fixture.detectChanges();
    const select = fixture.nativeElement.querySelector('#counter-select') as HTMLSelectElement;
    expect(select.value).toBe('3');
  });

  it('keeps the selected counter after a single change and when options reload', () => {
    const counters = [1, 2, 3].map((id) => ({
      id,
      name: 'Counter ' + id,
      enabled: true,
      status: 'AVAILABLE',
    }));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const page: HTMLElement = fixture.nativeElement;
    const dropdown = () => page.querySelector<HTMLSelectElement>('#counter-select')!;
    snapshot.set({ counters, waiting: [] });
    session.flush({ role: 'OPERATOR' });
    http.expectOne('/api/counters/1/current').flush(counters[0]);
    fixture.detectChanges();

    dropdown().value = '3';
    dropdown().dispatchEvent(new Event('change'));
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/counter', 3]);
    params.next(convertToParamMap({ id: '3' }));
    fixture.detectChanges();
    http.expectOne('/api/counters/3/current').flush(counters[2]);
    fixture.detectChanges();
    expect(page.querySelector('h1')?.textContent).toBe('Counter 3');
    expect(dropdown().value).toBe('3');

    snapshot.set(null);
    fixture.detectChanges();
    snapshot.set({ counters, waiting: [] });
    fixture.detectChanges();
    expect(dropdown().selectedOptions[0].text).toBe('Counter 3');
  });

  it('hides the previous counter and cancels an obsolete lookup on route changes', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    session.flush({ role: 'OPERATOR' });
    http.expectOne('/api/counters/1/current').flush({
      id: 1,
      name: 'Counter 1',
      enabled: true,
      status: 'AVAILABLE',
      waitingCount: 1,
    });
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Call next customer');

    params.next(convertToParamMap({ id: '2' }));
    const obsoleteLookup = http.expectOne('/api/counters/2/current');
    fixture.detectChanges();
    expect(page.textContent).not.toContain('Call next customer');

    params.next(convertToParamMap({ id: '4' }));
    expect(obsoleteLookup.cancelled).toBe(true);
    http
      .expectOne('/api/counters/4/current')
      .flush({ code: 'COUNTER_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/kiosk'], { replaceUrl: true });
  });

  it('cancels an obsolete private lookup when another desk calls and moves on quickly', () => {
    const desk = {
      id: 1,
      name: 'Desk',
      enabled: true,
      status: 'AVAILABLE',
      currentTicket: null,
      categoryId: 1,
    };
    session.flush({ role: 'OPERATOR' });
    const first = http.expectOne('/api/counters/1/current');
    const called = { ...desk, status: 'CALLED', currentTicket: 'A001' };
    snapshot.set({ version: 1, counters: [called], waiting: [] });
    fixture.detectChanges();
    expect(first.cancelled).toBe(true);
    const lookup = http.expectOne('/api/counters/1/current');
    const next = { ...called, currentTicket: 'A002' };
    snapshot.set({ version: 2, counters: [next], waiting: [] });
    fixture.detectChanges();
    expect(lookup.cancelled).toBe(true);
    http
      .expectOne('/api/counters/1/current')
      .flush({ ...next, ticketId: 2, mobileNumber: '0772222222' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('A002');
    expect(fixture.nativeElement.textContent).toContain('0772222222');
    snapshot.set({ version: 3, counters: [next], waiting: [] });
    fixture.detectChanges();
    http.expectNone('/api/counters/1/current');
  });

  it('retries a failed ticket detail request on the next snapshot', () => {
    const desk = {
      id: 1,
      name: 'Desk',
      enabled: true,
      status: 'AVAILABLE',
      currentTicket: null,
      categoryId: 1,
    };
    const page = fixture.nativeElement as HTMLElement;
    snapshot.set({ version: 1, counters: [desk], waiting: [] });
    session.flush({ role: 'OPERATOR' });
    http.expectOne('/api/counters/1/current').flush({ ...desk, ticketId: null });
    fixture.detectChanges();

    const called = { ...desk, status: 'CALLED', currentTicket: 'A001' };
    snapshot.set({ version: 2, counters: [called], waiting: [] });
    fixture.detectChanges();
    http.expectOne('/api/counters/1/current').flush({}, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    http.expectNone('/api/counters/1/current');
    snapshot.set({ version: 3, counters: [called], waiting: [] });
    fixture.detectChanges();
    http
      .expectOne('/api/counters/1/current')
      .flush({ ...called, ticketId: 10, mobileNumber: '0771111111' });
    fixture.detectChanges();
    expect(page.textContent).toContain('0771111111');
  });

  it('synchronizes a second terminal and hides private details as soon as a counter is removed', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const desk = {
      id: 1,
      name: 'Desk',
      enabled: true,
      status: 'AVAILABLE',
      currentTicket: null,
      categoryId: 1,
    };
    const page = fixture.nativeElement as HTMLElement;
    snapshot.set({ version: 1, counters: [desk], waiting: [] });
    session.flush({ role: 'OPERATOR' });
    http.expectOne('/api/counters/1/current').flush({ ...desk, ticketId: null });
    fixture.detectChanges();

    const called = { ...desk, status: 'CALLED', currentTicket: 'A001' };
    snapshot.set({ version: 2, counters: [called], waiting: [] });
    fixture.detectChanges();
    http
      .expectOne('/api/counters/1/current')
      .flush({ ...called, ticketId: 10, mobileNumber: '0771111111' });
    fixture.detectChanges();
    expect(page.textContent).toContain('0771111111');
    snapshot.set({ version: 3, counters: [{ ...called, status: 'SERVING' }], waiting: [] });
    fixture.detectChanges();
    expect(page.textContent).toContain('Complete service');
    snapshot.set({
      version: 4,
      counters: [{ ...desk, name: 'Lab', enabled: false, status: 'CLOSED' }],
      waiting: [],
    });
    fixture.detectChanges();
    expect(page.textContent).not.toContain('0771111111');
    expect(page.querySelector('h1')?.textContent).toContain('Lab');
    expect(page.textContent?.toLowerCase()).toContain('counter closed');
    snapshot.set({ version: 5, counters: [{ ...desk, id: 2 }], waiting: [] });
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/kiosk'], { replaceUrl: true });
    expect(page.querySelector('.current')).toBeNull();
    http.expectNone('/api/counters/1/current');
  });

  it('never uses yesterday’s private record when a ticket number repeats after reconnect', () => {
    const page = fixture.nativeElement as HTMLElement;
    const called = {
      id: 1,
      name: 'Desk',
      enabled: true,
      status: 'CALLED',
      currentTicket: 'A001',
      categoryId: 1,
    };
    const today = { version: 1, businessDate: '2026-12-26', counters: [called], waiting: [] };
    snapshot.set(today);
    session.flush({ role: 'OPERATOR' });
    http
      .expectOne('/api/counters/1/current')
      .flush({ ...called, ticketId: 42, mobileNumber: '0771111111' });
    fixture.detectChanges();
    expect(page.textContent).toContain('0771111111');

    snapshot.set({ ...today, version: 3, businessDate: '2026-12-27' });
    fixture.detectChanges();
    expect(page.textContent).not.toContain('0771111111');
    http
      .expectOne('/api/counters/1/current')
      .flush({ ...called, ticketId: 43, mobileNumber: '0772222222' });
    fixture.detectChanges();
    expect(page.textContent).toContain('0772222222');
  });
});
