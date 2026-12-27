import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { map, switchMap, tap } from 'rxjs';

import { QueueStateService } from './queue-state';

type Role = 'ADMIN' | 'OPERATOR' | 'NONE';

@Injectable({ providedIn: 'root' })
export class StaffSession {
  private readonly http = inject(HttpClient);
  private readonly queue = inject(QueueStateService);
  readonly role = signal<Role>('NONE');

  restore() {
    this.role.set('NONE');
    return this.http.get<{ role: Role }>('/api/auth/session').pipe(
      map((session) => session.role),
      tap((role) => this.role.set(role)),
    );
  }

  logout() {
    return this.queue.ensureCsrf().pipe(
      switchMap((token) =>
        this.http.post<void>('/api/auth/logout', {}, { headers: { 'X-XSRF-TOKEN': token } }),
      ),
      tap(() => this.role.set('NONE')),
    );
  }
}
