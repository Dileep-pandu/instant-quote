import { Injectable, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, concat, map, of, switchMap, timeout, timer } from 'rxjs';

import { ApiError, PartConfig, Quote } from '../api/models';
import { QuoteApi, toApiErrors } from '../api/quote-api';

export const DEBOUNCE_MS = 300;
export const TIMEOUT_MS = 10_000;

export type QuoteState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; quote: Quote }
  | { status: 'failed'; errors: ApiError[] };

/**
 * Keeps one quote in step with the part being edited.
 *
 * The debounce sits inside switchMap on purpose. Every edit immediately drops the old price and
 * cancels any request in flight, and only then waits for typing to pause. With debounceTime in
 * front of switchMap, the previous price would stay on screen next to the new form values.
 */
@Injectable()
export class LiveQuote {
  private readonly api = inject(QuoteApi);
  private readonly parts = new Subject<PartConfig | null>();
  private latest: PartConfig | null = null;

  readonly state = toSignal(this.parts.pipe(switchMap((part) => this.price(part))), {
    initialValue: { status: 'idle' } satisfies QuoteState,
  });

  /** Call on every edit; pass null while the form is not valid. */
  update(part: PartConfig | null): void {
    this.latest = part;
    this.parts.next(part);
  }

  retry(): void {
    this.update(this.latest);
  }

  private price(part: PartConfig | null): Observable<QuoteState> {
    if (part === null) {
      return of({ status: 'idle' });
    }
    return concat(
      of<QuoteState>({ status: 'loading' }),
      timer(DEBOUNCE_MS).pipe(
        switchMap(() => this.api.getQuote(part).pipe(timeout(TIMEOUT_MS))),
        map((quote): QuoteState => ({ status: 'ready', quote })),
        catchError((failure: unknown) =>
          of<QuoteState>({ status: 'failed', errors: toApiErrors(failure) }),
        ),
      ),
    );
  }
}
