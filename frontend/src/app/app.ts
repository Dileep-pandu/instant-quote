import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, map, of, startWith, switchMap } from 'rxjs';

import { Catalogue } from './api/models';
import { QuoteApi } from './api/quote-api';
import { QuotePage } from './quote/quote-page';

type CatalogueState =
  { status: 'loading' } | { status: 'ready'; catalogue: Catalogue } | { status: 'failed' };

/** Loads the catalogue; the form cannot be shown without it. */
@Component({
  selector: 'app-root',
  imports: [QuotePage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main>
      <h1>Instant quote</h1>
      <p class="intro">Describe your CNC-machined part to see what it costs.</p>
      @let state = catalogue();
      @switch (state.status) {
        @case ('loading') {
          <p role="status">Loading materials…</p>
        }
        @case ('ready') {
          <app-quote-page [catalogue]="state.catalogue" />
        }
        @case ('failed') {
          <div role="alert">
            <p>We could not load the materials. Check your connection and try again.</p>
            <button type="button" (click)="reload.next()">Try again</button>
          </div>
        }
      }
    </main>
  `,
  styles: `
    main {
      max-width: 72rem;
      margin: 0 auto;
      padding: 1.5rem 1rem 3rem;
    }
    h1 {
      margin: 0;
      font-size: 1.75rem;
    }
    .intro {
      margin: 0.25rem 0 1.5rem;
      color: var(--muted);
    }
  `,
})
export class App {
  private readonly api = inject(QuoteApi);
  protected readonly reload = new Subject<void>();

  protected readonly catalogue = toSignal(
    this.reload.pipe(
      startWith(undefined),
      switchMap(() => this.loadCatalogue()),
    ),
    { requireSync: true },
  );

  private loadCatalogue(): Observable<CatalogueState> {
    return this.api.getCatalogue().pipe(
      map((catalogue): CatalogueState => ({ status: 'ready', catalogue })),
      catchError(() => of<CatalogueState>({ status: 'failed' })),
      startWith<CatalogueState>({ status: 'loading' }),
    );
  }
}
