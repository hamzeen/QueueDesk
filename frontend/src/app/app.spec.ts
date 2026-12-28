import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { QueueStateService } from './core/api/queue-state';
import { App } from './app';
import { routes } from './app.routes';

describe('QueueDesk app shell', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('creates the app shell', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('shows the QueueDesk live title', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('[data-app-title]')?.textContent).toContain('QueueDesk');
  });

  it('links to the kiosk once through the brand and keeps the two staff links in navigation', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('[data-navigation-shell]')).toBeTruthy();
    expect(compiled.querySelectorAll('header a[href="/kiosk"]')).toHaveLength(1);
    expect(compiled.querySelector('[data-app-title]')?.getAttribute('href')).toBe('/kiosk');
    const links = Array.from(compiled.querySelectorAll('nav a'));
    expect(
      links.every((link) => link.querySelector('svg[aria-hidden="true"][focusable="false"]')),
    ).toBe(true);
    expect(links.map((link) => link.textContent.trim())).toEqual(['Staff terminal', 'Admin']);
  });

  async function openStaffPage(path: string, role: 'ADMIN' | 'OPERATOR' | 'NONE') {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl(path);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/health').flush({ status: 'UP', database: 'UP' });
    http.expectOne('/api/auth/session').flush({ role });
    http.expectOne('/api/auth/csrf').flush({ token: 'initial' });
    http.expectOne('/api/queue/state').flush({
      version: 1,
      counters: [{ id: 1, name: 'Counter 1', enabled: true, categoryId: 1, status: 'AVAILABLE' }],
      waiting: [],
      categories: [{ id: 1, name: 'General', permanent: true }],
    });
    if (path === '/admin' && role === 'ADMIN') {
      http.expectOne('/api/admin/state').flush({
        snapshot: {
          version: 1,
          counters: [],
          categories: [{ id: 1, name: 'General', permanent: true }],
        },
        reinstatableTickets: [],
      });
    } else if (path === '/counter/1' && role !== 'NONE') {
      http
        .expectOne('/api/counters/1/current')
        .flush({ id: 1, name: 'Counter 1', status: 'AVAILABLE' });
    }
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    return {
      fixture,
      http,
      page,
      avatar: page.querySelector<HTMLButtonElement>('button[aria-controls="account-panel"]')!,
    };
  }

  it('shows the admin account in a dismissible menu and signs out securely', async () => {
    const { fixture, http, page, avatar } = await openStaffPage('/admin', 'ADMIN');
    expect(page.querySelector('.admin-heading button')).toBeNull();
    expect(page.querySelector('.health')?.textContent).toContain('Connected');
    expect(avatar.getAttribute('aria-expanded')).toBe('false');
    avatar.click();
    fixture.detectChanges();
    const panel = page.querySelector<HTMLElement>('#account-panel')!;
    expect(panel.textContent).toContain('Administrator');
    expect(panel.textContent).toContain('Admin account');
    panel.querySelector('button')!.focus();
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(document.activeElement).toBe(avatar);
    expect(avatar.getAttribute('aria-expanded')).toBe('false');
    avatar.click();
    fixture.detectChanges();
    page.querySelector('main')!.click();
    fixture.detectChanges();
    expect(avatar.getAttribute('aria-expanded')).toBe('false');
    avatar.click();
    fixture.detectChanges();
    page.querySelector<HTMLButtonElement>('#account-panel button')!.click();
    http.expectOne('/api/auth/csrf').flush({ token: 'new-token' });
    const logout = http.expectOne({ method: 'POST', url: '/api/auth/logout' });
    expect(logout.request.headers.get('X-XSRF-TOKEN')).toBe('new-token');
    logout.flush(null);
    fixture.detectChanges();
    expect(page.querySelector('app-sign-in')).toBeTruthy();
    expect(page.querySelector('#account-panel')).toBeNull();
    expect(document.activeElement).toBe(page.querySelector('input[type="password"]'));
    http.verify();
  });

  it('identifies an operator and keeps the terminal open if sign-out fails', async () => {
    const { fixture, http, page, avatar } = await openStaffPage('/counter/1', 'OPERATOR');
    avatar.click();
    fixture.detectChanges();
    expect(page.querySelector('#account-panel')?.textContent).toContain('Operator');
    page.querySelector<HTMLButtonElement>('#account-panel button')!.click();
    http.expectOne('/api/auth/csrf').flush({ token: 'csrf' });
    http.expectOne('/api/auth/logout').flush(null, { status: 500, statusText: 'Failed' });
    fixture.detectChanges();
    expect(page.querySelector('#account-panel [role="alert"]')).toBeTruthy();
    expect(page.querySelector('#counter-title')).toBeTruthy();
    page.querySelector<HTMLButtonElement>('#account-panel button')!.click();
    http.expectOne('/api/auth/csrf').flush({ token: 'csrf' });
    http.expectOne('/api/auth/logout').flush(null);
    fixture.detectChanges();
    expect(page.querySelector('app-sign-in')).toBeTruthy();
    expect(page.querySelector('#account-panel')).toBeNull();
    http.verify();
  });

  it('waits for the new session before loading a terminal after leaving administration', async () => {
    const { fixture, http, page } = await openStaffPage('/admin', 'ADMIN');
    await TestBed.inject(Router).navigateByUrl('/counter/1');
    fixture.detectChanges();
    http.expectNone('/api/counters/1/current');
    http.expectOne('/api/auth/session').flush({ role: 'ADMIN' });
    http
      .expectOne('/api/counters/1/current')
      .flush({ id: 1, name: 'Counter 1', status: 'AVAILABLE' });
    fixture.detectChanges();
    expect(page.querySelector('#counter-title')?.textContent).toBe('Counter 1');
  });

  it('keeps the administrator role at a staff terminal and closes the menu on navigation', async () => {
    const { fixture, page, avatar } = await openStaffPage('/counter/1', 'ADMIN');
    avatar.click();
    fixture.detectChanges();
    expect(page.querySelector('#account-panel')?.textContent).toContain('Administrator');
    await TestBed.inject(Router).navigateByUrl('/counter/2');
    fixture.detectChanges();
    expect(avatar.getAttribute('aria-expanded')).toBe('false');
  });

  it('shows the avatar after signing in and leaves the disclosure when focus moves to navigation', async () => {
    const { fixture, page, http } = await openStaffPage('/admin', 'NONE');
    const input = page.querySelector('input')!;
    input.value = 'mock-admin';
    input.dispatchEvent(new Event('input'));
    page.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    http.expectOne('/api/auth/csrf').flush({ token: 'test' });
    http.expectOne('/api/auth/admin/login').flush({ role: 'ADMIN' });
    http.expectOne('/api/admin/state').flush({
      snapshot: {
        version: 1,
        counters: [],
        categories: [{ id: 1, name: 'General', permanent: true }],
      },
      reinstatableTickets: [],
    });
    fixture.detectChanges();
    const avatar = page.querySelector<HTMLButtonElement>('button[aria-controls="account-panel"]')!;
    avatar.click();
    fixture.detectChanges();
    expect(avatar.getAttribute('aria-expanded')).toBe('true');
    page.querySelector<HTMLAnchorElement>('nav a')!.focus();
    fixture.detectChanges();
    expect(avatar.getAttribute('aria-expanded')).toBe('false');
    http.verify();
  });

  it('hides the avatar when signed out', async () => {
    const { page, http } = await openStaffPage('/admin', 'NONE');
    expect(page.querySelector('app-sign-in')).toBeTruthy();
    expect(page.querySelector('button[aria-controls="account-panel"]')).toBeNull();
    http.verify();
  });

  it('announces a lost queue connection and recovery in the first row', async () => {
    const { fixture, page } = await openStaffPage('/admin', 'ADMIN');
    const state = TestBed.inject(QueueStateService);
    const status = page.querySelector('.top-row [role="status"]')!;
    state.stale.set(true);
    fixture.detectChanges();
    expect(status.textContent).toContain('Disconnected');
    state.stale.set(false);
    fixture.detectChanges();
    expect(status.textContent).toContain('Connected');
  });

  it('keeps Staff terminal active only on counter routes', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);
    const page: HTMLElement = fixture.nativeElement;

    for (const path of ['/counter/1', '/counter/2']) {
      await router.navigateByUrl(path);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(page.querySelector('nav a.active')?.textContent?.trim()).toBe('Staff terminal');
    }
    expect(page.querySelector('nav a.active')?.getAttribute('aria-current')).toBe('location');

    await router.navigateByUrl('/admin');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(page.querySelector('nav a.active')?.textContent?.trim()).toBe('Admin');
    expect(page.querySelector('nav a[href="/counter/1"]')?.hasAttribute('aria-current')).toBe(
      false,
    );

    await router.navigateByUrl('/counter/2/extra');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(page.querySelector('nav a.active')).toBeNull();
  });

  it('removes the navigation shell on kiosk and display routes', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);

    await router.navigateByUrl('/kiosk');
    fixture.detectChanges();
    let compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('[data-navigation-shell]')).toBeNull();
    expect(compiled.querySelector('#main-content')?.classList.contains('fullscreen-main')).toBe(
      true,
    );

    await router.navigateByUrl('/display/1');
    fixture.detectChanges();
    compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('[data-navigation-shell]')).toBeNull();
  });

  it('defines the four placeholder route families and an unmatched route', () => {
    expect(routes.map((route) => route.path)).toEqual([
      '',
      'kiosk',
      'counter/:id',
      'display/:id',
      'admin',
      '**',
    ]);
  });
});
