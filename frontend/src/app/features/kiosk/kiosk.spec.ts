import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { Kiosk } from './kiosk';
import { QueueStateService } from '../../core/api/queue-state';

describe('Kiosk', () => {
  let component: Kiosk;
  let fixture: ComponentFixture<Kiosk>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Kiosk],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(Kiosk);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  function welcome() {
    const state = TestBed.inject(QueueStateService);
    state.connected.set(true);
    state.snapshot.set({
      version: 1,
      businessDate: '2026-12-23',
      serverTime: '2026-12-23T12:00:00Z',
      categories: [{ id: 1, name: 'General', permanent: true }],
      waiting: [],
      counters: [
        {
          id: 1,
          name: 'Counter 1',
          enabled: true,
          status: 'AVAILABLE',
          currentTicket: null,
          categoryId: 1,
          callRevision: 0,
        },
        {
          id: 2,
          name: 'Counter 2',
          enabled: true,
          status: 'AVAILABLE',
          currentTicket: null,
          categoryId: 1,
          callRevision: 0,
        },
      ],
      waitingCount: 0,
      atCountersCount: 0,
      completedCount: 0,
    });

    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('renders the welcome ticket card', () => {
    const element = welcome();
    expect(element.querySelector('select')).toBeNull();

    expect(element.querySelector('.kiosk-card')).toBeTruthy();
    expect(element.querySelector('.ticket-icon')).toBeTruthy();
    expect(element.querySelector('h1')?.textContent).toContain('Welcome');
  });

  it('requires a service, disables closed services and resets after issuance', () => {
    const page = welcome();
    const state = TestBed.inject(QueueStateService);
    const http = TestBed.inject(HttpTestingController);
    const single = state.snapshot()!;
    const multiple = {
      ...single,
      categories: [
        ...single.categories,
        { id: 2, name: 'Reports', permanent: false },
        { id: 3, name: 'Lab', permanent: false },
      ],
      counters: [single.counters[0], { ...single.counters[1], enabled: false, categoryId: 2 }],
    };
    state.snapshot.set(multiple);
    fixture.detectChanges();
    const select = page.querySelector('select')!;
    const button = page.querySelector('button')!;
    expect(button.disabled).toBe(true);
    expect(select.options[3].disabled).toBe(true);
    expect(select.options[3].text).toContain('Unavailable');
    select.value = '1';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(button.disabled).toBe(false);
    // A queued change event can arrive after the live update disabled Reports.
    select.value = '2';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(button.disabled).toBe(true);
    expect(select.value).toBe('');
    expect(select.options[2].disabled).toBe(true);
    const open = {
      ...multiple,
      counters: [single.counters[0], { ...multiple.counters[1], enabled: true }],
    };
    state.snapshot.set(open);
    fixture.detectChanges();
    select.value = '2';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    state.snapshot.set(multiple);
    fixture.detectChanges();
    expect(select.value).toBe('');
    expect(button.disabled).toBe(true);
    state.snapshot.set(open);
    fixture.detectChanges();
    select.value = '2';
    select.dispatchEvent(new Event('change'));
    const mobile = page.querySelector('input')!;
    mobile.value = '0771234567';
    mobile.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(button.disabled).toBe(false);
    button.click();
    http.match('/api/auth/csrf').forEach((req) => req.flush({ token: 'csrf' }));
    const request = http.expectOne('/api/tickets');
    expect(request.request.body).toEqual({ mobile: '0771234567', categoryId: 2 });
    request.flush({ outcome: 'ISSUED', ticketNumber: 'A001' });
    component.done();
    fixture.detectChanges();
    expect(page.querySelector('select')?.value).toBe('');
    state.snapshot.set(single);
    fixture.detectChanges();
    expect(page.querySelector('select')).toBeNull();
  });

  it('disables General when closed and resumes without a dropdown', () => {
    const page = welcome();
    const state = TestBed.inject(QueueStateService);
    const single = state.snapshot()!;
    state.snapshot.set({
      ...single,
      counters: single.counters.map((c) => ({ ...c, enabled: false })),
    });
    fixture.detectChanges();
    expect(page.querySelector('select')).toBeNull();
    expect(page.querySelector('button')?.disabled).toBe(true);
    expect(page.textContent).toContain('Service currently unavailable.');
    state.snapshot.set(single);
    fixture.detectChanges();
    expect(page.querySelector('button')?.disabled).toBe(false);
  });

  it('keeps a service selectable when its only open counter is serving another ticket', () => {
    const page = welcome();
    const state = TestBed.inject(QueueStateService);
    const initial = state.snapshot()!;
    const serving = {
      ...initial.counters[1],
      categoryId: 2,
      status: 'SERVING' as const,
      currentTicket: 'A001',
    };
    const services = {
      ...initial,
      categories: [...initial.categories, { id: 2, name: 'Reports', permanent: false }],
      counters: [initial.counters[0], serving],
    };
    state.snapshot.set(services);
    fixture.detectChanges();
    const select = page.querySelector('select')!;
    expect(select.options[2].disabled).toBe(false);
    select.value = '2';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(page.querySelector('button')?.disabled).toBe(false);

    state.snapshot.set({
      ...services,
      counters: [initial.counters[0], { ...serving, status: 'CALLED' }],
    });
    fixture.detectChanges();
    expect(select.value).toBe('2');
    expect(select.options[2].disabled).toBe(false);
    expect(page.querySelector('button')?.disabled).toBe(false);
  });

  function chooseReports() {
    const page = welcome();
    const state = TestBed.inject(QueueStateService);
    const http = TestBed.inject(HttpTestingController);
    const single = state.snapshot()!;
    const services = {
      ...single,
      version: 2,
      categories: [...single.categories, { id: 2, name: 'Reports', permanent: false }],
      counters: [single.counters[0], { ...single.counters[1], categoryId: 2 }],
    };
    http.expectOne('/api/queue/state').flush(services);
    fixture.detectChanges();
    const select = page.querySelector('select')!;
    select.value = '2';
    select.dispatchEvent(new Event('change'));
    const mobile = page.querySelector('input')!;
    mobile.value = '0771234567';
    mobile.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    page.querySelector('button')!.click();
    return { page, state, http, single, services, select };
  }

  function submitReports() {
    const setup = chooseReports();
    setup.http.match('/api/auth/csrf').forEach((req) => req.flush({ token: 'csrf' }));
    return { ...setup, request: setup.http.expectOne('/api/tickets') };
  }

  it('stops submission when Reports closes while the security token is pending', () => {
    const { page, state, http, single, services, select } = chooseReports();
    state.snapshot.set({
      ...services,
      version: 3,
      counters: [single.counters[0], { ...services.counters[1], enabled: false }],
    });
    fixture.detectChanges();
    http.match('/api/auth/csrf').forEach((req) => req.flush({ token: 'csrf' }));
    fixture.detectChanges();
    http.expectNone('/api/tickets');
    http.expectOne('/api/queue/state').flush(null, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(page.querySelector('[role="alert"]')?.textContent).toContain('Choose another service');
    expect(select.value).toBe('');
    expect(select.options[2].disabled).toBe(true);
    expect(page.querySelector('button')?.disabled).toBe(true);
    expect(select.disabled).toBe(false);
    expect(page.querySelector('input')?.value).toBe('0771234567');
    select.value = '1';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(page.querySelector('button')?.disabled).toBe(false);
  });

  it('requires a new choice when the last Reports counter moves to General before submission', () => {
    const { page, state, http, single, services, select } = chooseReports();
    const reassigned = { ...services, version: 3, counters: single.counters };
    state.snapshot.set(reassigned);
    fixture.detectChanges();
    http.match('/api/auth/csrf').forEach((req) => req.flush({ token: 'csrf' }));
    http.expectNone('/api/tickets');
    http.expectOne('/api/queue/state').flush(reassigned);
    fixture.detectChanges();

    expect(select.value).toBe('');
    expect(select.options[1].disabled).toBe(false);
    expect(select.options[2].disabled).toBe(true);
    expect(select.options[2].text).toContain('Unavailable');
    expect(page.querySelector('button')?.disabled).toBe(true);

    state.snapshot.set({ ...services, version: 4 });
    fixture.detectChanges();
    expect(select.options[2].disabled).toBe(false);
    expect(select.value).toBe('');
    expect(page.querySelector('button')?.disabled).toBe(true);
    expect(page.querySelector('input')?.value).toBe('0771234567');
  });

  it('still blocks issuance if the live connection drops during a service refresh', () => {
    const { page, state, http, request } = submitReports();
    request.flush({ code: 'CATEGORY_UNAVAILABLE' }, { status: 409, statusText: 'Conflict' });
    state.connected.set(false);
    state.stale.set(true);
    http.expectOne('/api/queue/state').flush(null, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(page.querySelector('select')?.disabled).toBe(true);
    expect(page.querySelector('button')?.disabled).toBe(true);
    expect(page.textContent).toContain('Disconnected');
  });

  it('automatically restores General if Reports is removed before a stale request fails', () => {
    const { page, state, http, single, request } = submitReports();
    const onlyGeneral = { ...single, version: 3 };
    state.snapshot.set(onlyGeneral);
    fixture.detectChanges();
    request.flush(
      { code: 'CATEGORY_UNAVAILABLE', message: 'Choose another service.' },
      { status: 409, statusText: 'Conflict' },
    );
    http.expectOne('/api/queue/state').flush(onlyGeneral);
    fixture.detectChanges();
    expect(page.querySelector('select')).toBeNull();
    expect(page.textContent).not.toContain('Choose another service.');
    expect(page.querySelector('button')?.disabled).toBe(false);
    page.querySelector('button')!.click();
    http.expectOne('/api/auth/csrf').flush({ token: 'csrf' });
    const retry = http.expectOne('/api/tickets');
    expect(retry.request.body.categoryId).toBe(1);
    retry.flush({ outcome: 'ISSUED', ticketNumber: 'A001' });
  });

  it('refreshes after a service is rejected and does not silently switch to General', () => {
    const { page, state, http, single, services, select, request } = submitReports();
    request.flush(
      { code: 'CATEGORY_UNAVAILABLE', message: 'Choose another service.' },
      { status: 409, statusText: 'Conflict' },
    );
    http
      .expectOne('/api/queue/state')
      .flush({ ...services, version: 3, counters: [single.counters[0]] });
    fixture.detectChanges();
    expect(select.value).toBe('');
    expect(select.options[2].disabled).toBe(true);
    expect(page.querySelector('button')?.disabled).toBe(true);
    expect(page.textContent).toContain('Choose another service.');
    select.value = '1';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(page.textContent).not.toContain('Choose another service.');
    state.snapshot.set({ ...services, version: 4, counters: [] });
    fixture.detectChanges();
    expect(page.querySelector('select')).toBeTruthy();
    expect(page.textContent).toContain('Service currently unavailable.');
    expect(select.options[1].disabled).toBe(true);
  });

  it('includes General automatically when only one service exists', () => {
    const page = welcome();
    const http = TestBed.inject(HttpTestingController);
    const mobile = page.querySelector('input')!;
    mobile.value = '0771234567';
    mobile.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    page.querySelector('button')!.click();
    http.match('/api/auth/csrf').forEach((req) => req.flush({ token: 'csrf' }));
    const request = http.expectOne('/api/tickets');
    expect(request.request.body.categoryId).toBe(1);
    request.flush({ outcome: 'ISSUED', ticketNumber: 'A001' });
    component.done();
  });
});
