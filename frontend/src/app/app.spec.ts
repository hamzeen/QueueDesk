import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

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

  it('renders the responsive navigation shell marker', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('[data-navigation-shell]')).toBeTruthy();
    const links = Array.from(compiled.querySelectorAll('nav a'));
    expect(
      links.every((link) => link.querySelector('svg[aria-hidden="true"][focusable="false"]')),
    ).toBe(true);
    expect(links.map((link) => link.textContent.trim())).toEqual([
      'Ticket kiosk',
      'Staff terminal',
      'Admin',
    ]);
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
