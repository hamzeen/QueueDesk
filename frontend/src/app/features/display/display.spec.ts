import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { Display } from './display';
import { QueueStateService } from '../../core/api/queue-state';

describe('Display', () => {
  let component: Display;
  let fixture: ComponentFixture<Display>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Display],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } },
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
    state.stale.set(false);
    state.snapshot.set({
      version: 1,
      businessDate: '2026-12-23',
      serverTime: '2026-12-23T12:00:00Z',
      waiting,
      counters: [
        {
          id: 1,
          name: 'Counter 1',
          enabled: true,
          status,
          currentTicket,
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

  it('shows Idle below Counter Open when the counter is available', () => {
    const element = showCounter('AVAILABLE', null);

    expect(element.querySelector('.cue')?.textContent?.trim()).toBe('Counter Open');
    expect(element.querySelector('.available-guidance')?.textContent?.trim()).toBe('Idle');
    expect(element.querySelector('.ticket')).toBeNull();
    expect(element.querySelector('.next p')?.textContent).toBe('Next in Queue');
    expect(element.querySelector('.next')?.textContent).toContain('2 customers waiting');
  });

  it('still shows the ticket number and queue for a serving counter', () => {
    const element = showCounter('SERVING', 'A001');

    expect(element.querySelector('.cue')?.textContent?.trim()).toBe('Now serving');
    expect(element.querySelector('.ticket')?.textContent?.trim()).toBe('A001');
    expect(element.querySelector('.available-guidance')).toBeNull();
    expect(element.querySelector('.next')?.textContent).toContain('2 customers waiting');
  });
});
