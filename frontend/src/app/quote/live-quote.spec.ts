import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { PartConfig, Quote } from '../api/models';
import { QuoteApi } from '../api/quote-api';
import { PART, makeQuote } from '../testing';
import { DEBOUNCE_MS, LiveQuote, TIMEOUT_MS } from './live-quote';

const withQuantity = (quantity: number): PartConfig => ({ ...PART, quantity });

describe('LiveQuote', () => {
  let live: LiveQuote;
  let http: HttpTestingController;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [LiveQuote, provideHttpClient(), provideHttpClientTesting()],
    });
    live = TestBed.inject(LiveQuote);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('sends one request for a burst of edits, with the last values', () => {
    for (const quantity of [2, 25, 250]) {
      live.update(withQuantity(quantity));
      vi.advanceTimersByTime(DEBOUNCE_MS - 1);
    }
    http.expectNone('/api/quotes');

    vi.advanceTimersByTime(1);
    const request = http.expectOne('/api/quotes');
    expect(request.request.body.quantity).toBe(250);
    request.flush(makeQuote());
    expect(live.state()).toEqual({ status: 'ready', quote: makeQuote() });
  });

  it('drops the old price as soon as the part changes, before the debounce ends', () => {
    live.update(PART);
    vi.advanceTimersByTime(DEBOUNCE_MS);
    http.expectOne('/api/quotes').flush(makeQuote());

    live.update(withQuantity(26));
    expect(live.state().status).toBe('loading');
  });

  it('cancels the request in flight when the part changes', () => {
    live.update(PART);
    vi.advanceTimersByTime(DEBOUNCE_MS);
    const first = http.expectOne('/api/quotes');

    live.update(withQuantity(26));
    expect(first.cancelled).toBe(true);
  });

  it('drops the price and cancels the request when the form becomes invalid', () => {
    live.update(PART);
    vi.advanceTimersByTime(DEBOUNCE_MS);
    const request = http.expectOne('/api/quotes');

    live.update(null);
    expect(request.cancelled).toBe(true);
    expect(live.state()).toEqual({ status: 'idle' });
  });

  it('recovers after a failure when retried', () => {
    live.update(PART);
    vi.advanceTimersByTime(DEBOUNCE_MS);
    http.expectOne('/api/quotes').error(new ProgressEvent('error'));
    expect(live.state().status).toBe('failed');

    live.retry();
    vi.advanceTimersByTime(DEBOUNCE_MS);
    const request = http.expectOne('/api/quotes');
    expect(request.request.body).toEqual(PART);
    request.flush(makeQuote());
    expect(live.state().status).toBe('ready');
  });

  it('gives up on a request that never answers', () => {
    live.update(PART);
    vi.advanceTimersByTime(DEBOUNCE_MS);
    http.expectOne('/api/quotes');
    vi.advanceTimersByTime(TIMEOUT_MS);
    expect(live.state().status).toBe('failed');
  });
});

describe('LiveQuote with responses out of order', () => {
  it('ignores a late response for an earlier part', () => {
    vi.useFakeTimers();
    const responses: Subject<Quote>[] = [];
    const getQuote = () => {
      const response = new Subject<Quote>();
      responses.push(response);
      return response;
    };
    TestBed.configureTestingModule({
      providers: [LiveQuote, { provide: QuoteApi, useValue: { getQuote } }],
    });
    const live = TestBed.inject(LiveQuote);
    const newer = makeQuote({ currency: 'NEW' });

    live.update(withQuantity(1));
    vi.advanceTimersByTime(DEBOUNCE_MS);
    live.update(withQuantity(2));
    vi.advanceTimersByTime(DEBOUNCE_MS);

    responses[1].next(newer);
    responses[0].next(makeQuote({ currency: 'OLD' }));

    expect(live.state()).toEqual({ status: 'ready', quote: newer });
    vi.useRealTimers();
  });
});
