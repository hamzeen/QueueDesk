import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', redirectTo: 'kiosk', pathMatch: 'full' },
  {
    path: 'kiosk',
    title: 'QueueDesk — Kiosk',
    loadComponent: () => import('./features/kiosk/kiosk').then((m) => m.Kiosk),
  },
  {
    path: 'counter/:id',
    title: 'QueueDesk — Counter',
    loadComponent: () => import('./features/counter/counter').then((m) => m.Counter),
  },
  {
    path: 'display/:id',
    title: 'QueueDesk — Display',
    loadComponent: () => import('./features/display/display').then((m) => m.Display),
  },
  {
    path: 'admin',
    title: 'QueueDesk — Administration',
    loadComponent: () => import('./features/admin/admin').then((m) => m.Admin),
  },
  {
    path: '**',
    title: 'QueueDesk — Page not found',
    loadComponent: () => import('./shared/not-found/not-found').then((m) => m.NotFound),
  },
];
