import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { PART, makeQuote } from '../testing';
import { Quote } from './models';
import { QuoteApi, toApiErrors } from './quote-api';

describe('QuoteApi', () => {
  it('posts the part and returns the quote', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    let received: Quote | undefined;
    TestBed.inject(QuoteApi)
      .getQuote(PART)
      .subscribe((quote) => (received = quote));

    const request = TestBed.inject(HttpTestingController).expectOne('/api/quotes');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(PART);
    request.flush(makeQuote());
    expect(received).toEqual(makeQuote());
  });
});

describe('toApiErrors', () => {
  it('keeps the errors the API sent', () => {
    const errors = [{ field: 'quantity', code: 'too_large', message: 'Too many.' }];
    expect(toApiErrors(new HttpErrorResponse({ status: 422, error: { errors } }))).toEqual(errors);
  });

  it.each<[string, () => unknown]>([
    [
      'no connection',
      () => new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') }),
    ],
    ['an HTML error page', () => new HttpErrorResponse({ status: 502, error: '<html></html>' })],
    ['an empty body', () => new HttpErrorResponse({ status: 500, error: null })],
    ['a timeout', () => new Error('timed out')],
  ])('falls back to one general error for %s', (_, makeFailure) => {
    const errors = toApiErrors(makeFailure());
    expect(errors.map((error) => error.field)).toEqual([null]);
  });
});
