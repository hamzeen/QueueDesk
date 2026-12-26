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
    waitingCount?: number;
    waiting?: { ticketNumber: string }[];
    counters: { id: number; name: string }[];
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

  it('shows a clear message for a counter that is not configured', () => {
    params.next(convertToParamMap({ id: '4' }));
    session.flush({ role: 'OPERATOR' });
    http
      .expectOne('/api/counters/4/current')
      .flush(
        { code: 'COUNTER_NOT_FOUND', message: 'Counter not found.' },
        { status: 404, statusText: 'Not Found' },
      );
    fixture.detectChanges();

    const page: HTMLElement = fixture.nativeElement;
    expect(page.querySelector('h1')?.textContent).toBe('Counter not found');
    expect(page.querySelector('[role="alert"]')?.textContent).toContain(
      'Counter 4 is not configured',
    );
    expect(page.textContent).not.toContain('Loading counter');
  });

  it('disables calling when the live queue empties and enables it when a ticket arrives', () => {
    const desk = { id: 1, name: 'Counter 1', enabled: true, status: 'AVAILABLE' };
    session.flush({ role: 'OPERATOR' });
    http.expectOne('/api/counters/1/current').flush({ ...desk, waitingCount: 1 });
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    const call = page.querySelector<HTMLButtonElement>('.current button')!;
    expect(call.disabled).toBe(true);

    const empty = { counters: [desk], waitingCount: 0, waiting: [] };
    const waiting = { counters: [desk], waitingCount: 1, waiting: [{ ticketNumber: 'A001' }] };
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
    snapshot.set({ counters });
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
    snapshot.set({ counters });
    fixture.detectChanges();
    expect(dropdown().selectedOptions[0].textContent).toBe('Counter 3');
  });

  it('hides the previous counter and cancels an obsolete lookup on route changes', () => {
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
    expect(page.querySelector('h1')?.textContent).toBe('Counter not found');
  });
});
