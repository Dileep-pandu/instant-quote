import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiError, Catalogue, PartConfig, Quote } from './models';

@Injectable({ providedIn: 'root' })
export class QuoteApi {
  private readonly http = inject(HttpClient);

  getCatalogue(): Observable<Catalogue> {
    return this.http.get<Catalogue>('/api/catalogue');
  }

  getQuote(part: PartConfig): Observable<Quote> {
    return this.http.post<Quote>('/api/quotes', part);
  }
}

/** The errors in an API response, or one general error if the API could not be reached. */
export function toApiErrors(failure: unknown): ApiError[] {
  if (failure instanceof HttpErrorResponse) {
    const errors: unknown = failure.error?.errors;
    if (Array.isArray(errors) && errors.length > 0) {
      return errors;
    }
  }
  return [
    {
      field: null,
      code: 'unreachable',
      message: 'We could not reach the pricing service. Check your connection and try again.',
    },
  ];
}
