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

  function showCounter(status: 'AVAILABLE' | 'SERVING', currentTicket: string | null): HTMLElement {
    const state = TestBed.inject(QueueStateService);
    state.stale.set(false);
    state.snapshot.set({
      version: 1,
      businessDate: '2026-12-23',
      serverTime: '2026-12-23T12:00:00Z',
      waiting: [{ ticketNumber: 'A002' }, { ticketNumber: 'A003' }],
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
      waitingCount: 2,
      atCountersCount: status === 'SERVING' ? 1 : 0,
      completedCount: 0,
    });

    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it('invites the first customer to take a ticket only while the queue is empty', () => {
    const element = showCounter('AVAILABLE', null);
    const state = TestBed.inject(QueueStateService);
    const queued = state.snapshot()!;
    state.snapshot.set({ ...queued, waiting: [], waitingCount: 0 });
    fixture.detectChanges();

    const footer = element.querySelector('.next')!;
    expect(footer.textContent).toContain('You can be first in line!');
    expect(footer.textContent).toContain('Take a ticket at the kiosk to get started.');
    expect(footer.textContent).not.toContain('Next in Queue');
    expect(footer.textContent).not.toContain('0 customers waiting');

    state.snapshot.set(queued);
    fixture.detectChanges();
    expect(footer.textContent).toContain('Next in Queue');
    expect(footer.textContent).toContain('A002');
    expect(footer.textContent).toContain('2 customers waiting');
    expect(footer.textContent).not.toContain('You can be first in line!');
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
