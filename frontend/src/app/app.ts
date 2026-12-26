import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { Health, HealthResponse } from './core/api/health';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app-shell.html',
  styleUrl: './app-shell.css',
})
export class App {
  private readonly health = inject(Health);
  private readonly router = inject(Router);
  protected readonly healthState = signal<'LOADING' | 'UP' | 'UNAVAILABLE'>('LOADING');
  protected readonly customerRoute = signal(this.isCustomerRoute(this.router.url));
  protected readonly staffRoute = signal(this.isStaffRoute());

  constructor() {
    this.router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd)).subscribe((event) => {
      this.customerRoute.set(this.isCustomerRoute(event.urlAfterRedirects));
      this.staffRoute.set(this.isStaffRoute());
    });
    this.health.get().subscribe((response: HealthResponse) => {
      this.healthState.set(response.status === 'UP' ? 'UP' : 'UNAVAILABLE');
    });
  }

  private isCustomerRoute(url: string): boolean {
    return url === '/kiosk' || url.startsWith('/display/');
  }

  private isStaffRoute(): boolean {
    return this.router.routerState.snapshot.root.firstChild?.routeConfig?.path === 'counter/:id';
  }
}
