import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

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

  it('renders the welcome ticket card', () => {
    const state = TestBed.inject(QueueStateService);
    state.connected.set(true);
    state.snapshot.set({
      version: 1,
      businessDate: '2026-12-23',
      serverTime: '2026-12-23T12:00:00Z',
      waiting: [],
      counters: [
        { id: 1, name: 'Counter 1', enabled: true, status: 'AVAILABLE', currentTicket: null, callRevision: 0 },
        { id: 2, name: 'Counter 2', enabled: true, status: 'AVAILABLE', currentTicket: null, callRevision: 0 },
      ],
      waitingCount: 0,
      atCountersCount: 0,
      completedCount: 0,
    });

    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.kiosk-card')).toBeTruthy();
    expect(element.querySelector('.ticket-icon')).toBeTruthy();
    expect(element.querySelector('h1')?.textContent).toContain('Welcome');
  });
});
