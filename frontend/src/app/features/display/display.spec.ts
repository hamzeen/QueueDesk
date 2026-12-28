import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { vi } from 'vitest';
import { BehaviorSubject } from 'rxjs';
import { Router, ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { Display } from './display';
import { QueueStateService } from '../../core/api/queue-state';

describe('Display', () => {
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let component: Display;
  let fixture: ComponentFixture<Display>;

  beforeEach(async () => {
    params = new BehaviorSubject(convertToParamMap({ id: '1' }));
    await TestBed.configureTestingModule({
      imports: [Display],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: params.value }, paramMap: params },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Display);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  function showCounter(
    status: 'AVAILABLE' | 'SERVING' | 'CALLED',
    currentTicket: string | null,
    waiting = [{ ticketNumber: 'A002' }, { ticketNumber: 'A003' }],
  ): HTMLElement {
    const state = TestBed.inject(QueueStateService);
    state.connected.set(true);
    state.stale.set(false);
    state.snapshot.set({
      version: 1,
      businessDate: '2026-12-23',
      serverTime: '2026-12-23T12:00:00Z',
      categories: [{ id: 1, name: 'General', permanent: true }],
      waiting: waiting.map((ticket) => ({ categoryId: 1, ...ticket })),
      counters: [
        {
          id: 1,
          name: 'Counter 1',
          enabled: true,
          status,
          currentTicket,
          categoryId: 1,
          callRevision: 0,
        },
      ],
      waitingCount: waiting.length,
      atCountersCount: status === 'SERVING' ? 1 : 0,
      completedCount: 0,
    });

    fixture.detectChanges();
    return fixture.nativeElement;
  }

  const instruction = 'Take a ticket at the kiosk to get started.';

  it.each(['CALLED', 'SERVING'] as const)(
    'keeps the %s ticket prominent when nobody is waiting',
    (status) => {
      const element = showCounter(status, 'A001', []);
      expect(element.querySelector('.ticket')?.textContent?.trim()).toBe('A001');
      expect(element.querySelector('.next p')?.textContent?.trim()).toBe('No customers waiting');
      expect(element.querySelector('.kiosk-guidance')?.textContent?.trim()).toBe(instruction);
    },
  );

  it('clears the last ticket and shows only kiosk guidance below the ready state', () => {
    const element = showCounter('SERVING', 'A001', []);
    expect(element.textContent).toContain('A001');

    showCounter('AVAILABLE', null, []);
    expect(element.textContent).not.toContain('A001');
    expect(element.textContent).not.toContain('Now serving');
    expect(element.querySelector('.available-guidance')?.textContent?.trim()).toBe(
      'Ready to serve',
    );
    expect(element.querySelector('.next')?.textContent?.trim()).toBe(instruction);

    showCounter('AVAILABLE', null);
    expect(element.querySelector('.next')?.textContent).toContain('A002');
    expect(element.querySelector('.kiosk-guidance')).toBeNull();
  });

  it('asks customers to wait for their ticket to be called at an available counter', () => {
    const element = showCounter('AVAILABLE', null, [{ ticketNumber: 'A001' }]);

    expect(element.querySelector('.cue')?.textContent?.trim()).toBe('Please wait');
    expect(element.querySelector('.available-guidance')?.textContent?.trim()).toBe(
      'Please approach a counter only when your ticket is called.',
    );
    expect(element.querySelector('.ticket')).toBeNull();
    expect(element.querySelector('.next p')?.textContent).toBe('Next in queue');
    expect(element.querySelector('.next span')?.textContent).toBe('A001');
    expect(element.querySelector('.next')?.textContent).toContain('1 customer waiting');
  });

  it('still shows the ticket number and queue for a serving counter', () => {
    const element = showCounter('SERVING', 'A001');

    expect(element.querySelector('.cue')?.textContent?.trim()).toBe('Now serving');
    expect(element.querySelector('.ticket')?.textContent?.trim()).toBe('A001');
    expect(element.querySelector('.available-guidance')).toBeNull();
    expect(element.querySelector('.next')?.textContent).toContain('2 customers waiting');
  });

  it('shows only the assigned category even when another ticket is first globally', () => {
    const page = showCounter('AVAILABLE', null);
    const state = TestBed.inject(QueueStateService);
    const current = state.snapshot()!;
    state.snapshot.set({
      ...current,
      waiting: [
        { ticketNumber: 'A001', categoryId: 2 },
        { ticketNumber: 'A002', categoryId: 1 },
      ],
    });
    fixture.detectChanges();
    expect(page.textContent).not.toContain('A001');
    expect(page.textContent).toContain('A002');
    expect(page.textContent).toContain('1 customer waiting');
  });

  it('redirects when a reused display route changes to an invalid ID', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    showCounter('AVAILABLE', null);
    expect(navigate).not.toHaveBeenCalled();
    params.next(convertToParamMap({ id: 'invalid' }));
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/kiosk'], { replaceUrl: true });
  });

  it('replaces a deleted counter display even when other counters exist', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const page = showCounter('CALLED', 'A001');
    const state = TestBed.inject(QueueStateService);
    const current = state.snapshot()!;
    state.snapshot.set({ ...current, version: 2, counters: [{ ...current.counters[0], id: 2 }] });
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/kiosk'], { replaceUrl: true });
    expect(page.textContent).not.toContain('A001');
  });
});
