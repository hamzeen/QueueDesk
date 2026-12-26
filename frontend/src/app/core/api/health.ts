import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of } from 'rxjs';

export interface HealthResponse {
  status: 'UP' | 'DOWN';
  database: 'UP' | 'DOWN';
}

@Injectable({ providedIn: 'root' })
export class Health {
  private readonly http = inject(HttpClient);

  get(): Observable<HealthResponse> {
    return this.http.get<HealthResponse>('/api/health').pipe(
      catchError((): Observable<HealthResponse> =>
        of<HealthResponse>({ status: 'DOWN', database: 'DOWN' }),
      ),
    );
  }
}
