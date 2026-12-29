import { BrowserPlatformLocation, PlatformLocation } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ApiError, Quote } from '../api/models';
import { CATALOGUE, PART, makeQuote } from '../testing';
import { DEBOUNCE_MS } from './live-quote';
import { QuotePage } from './quote-page';

describe('QuotePage', () => {
  let fixture: ComponentFixture<QuotePage>;
  let page: HTMLElement;
  let http: HttpTestingController;

  beforeEach(() => {
    vi.useFakeTimers();
    window.history.replaceState(null, '', '/');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        // TestBed fakes the address bar by default; use the real one to test the link.
        { provide: PlatformLocation, useClass: BrowserPlatformLocation },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    open();
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  function open(): void {
    fixture = TestBed.createComponent(QuotePage);
    fixture.componentRef.setInput('catalogue', CATALOGUE);
    page = fixture.nativeElement;
    fixture.detectChanges();
  }

  function type(id: string, value: string | number): void {
    const field = page.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)!;
    field.value = String(value);
    field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? 'change' : 'input'));
    fixture.detectChanges();
  }

  function leave(id: string): void {
    page.querySelector(`#${id}`)!.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
  }

  function fillInWorkedExample(): void {
    type('material', PART.material);
    type('length', 50);
    type('width', 40);
    type('height', 20);
    type('quantity', 25);
  }

  function expectRequest() {
    vi.advanceTimersByTime(DEBOUNCE_MS);
    return http.expectOne('/api/quotes');
  }

  function respond(quote: Quote = makeQuote()): void {
    expectRequest().flush(quote);
    fixture.detectChanges();
  }

  function reject(errors: ApiError[]): void {
    expectRequest().flush({ errors }, { status: 422, statusText: 'Unprocessable Content' });
    fixture.detectChanges();
  }

  const errorOf = (id: string) => page.querySelector(`#${id}-error`)!.textContent!.trim();
  const text = (selector: string) => page.querySelector(selector)?.textContent?.trim();
  const cards = () => [...page.querySelectorAll('.card')].map((card) => card.textContent!);

  describe('form', () => {
    it('asks for nothing and sends nothing until the part is complete', () => {
      type('material', PART.material);
      type('length', 50);
      vi.advanceTimersByTime(DEBOUNCE_MS);

      expect(['material', 'length', 'width', 'height', 'quantity'].map(errorOf)).toEqual(
        Array(5).fill(''),
      );
      expect(text('.status')).toContain('Fill in your part');
    });

    it.each([
      ['length', '', 'Enter the length in mm.'],
      ['width', '0', 'Width must be greater than 0.'],
      ['height', '-5', 'Height must be greater than 0.'],
      ['quantity', '', 'Enter a quantity.'],
      ['quantity', '0', 'Quantity must be greater than 0.'],
      ['quantity', '2.5', 'Quantity must be a whole number.'],
    ])('explains what is wrong with %s "%s" once the customer leaves it', (id, value, message) => {
      type(id, value);
      expect(errorOf(id)).toBe('');
      leave(id);
      expect(errorOf(id)).toBe(message);
    });

    it('asks for a material when it is skipped', () => {
      leave('material');
      expect(errorOf('material')).toBe('Choose a material.');
    });

    it('says a part is too large while typing, using the limit from the catalogue', () => {
      type('height', 151);
      expect(errorOf('height')).toBe('Height must be at most 150 mm.');
      type('height', 150);
      expect(errorOf('height')).toBe('');
    });
  });

  describe('live price', () => {
    it('sends the part and shows every lead time with total, unit price and delivery date', () => {
      fillInWorkedExample();
      expect(text('.status')).toBe('Updating prices…');

      const request = expectRequest();
      expect(request.request.body).toEqual(PART);
      request.flush(makeQuote());
      fixture.detectChanges();

      const [economy, standard, expedited] = cards();
      expect(economy).toContain('$304.20');
      expect(standard).toContain('$338.00');
      expect(standard).toContain('$13.52 per part');
      expect(standard).toContain('Sun, Jan 3, 2027');
      expect(expedited).toContain('$507.00');
    });

    it('removes the old prices as soon as a value changes', () => {
      fillInWorkedExample();
      respond();
      type('quantity', 26);
      expect(page.textContent).not.toContain('$');
      respond();
    });

    it('removes the prices when the form becomes invalid', () => {
      fillInWorkedExample();
      respond();
      type('length', '');
      expect(page.textContent).not.toContain('$');
    });

    it('shows the breakdown of the selected lead time', () => {
      fillInWorkedExample();
      respond();
      expect(text('caption')).toBe('Standard price breakdown');
      expect(text('table')).toContain('-$32.00');
      expect(text('tfoot td')).toBe('$338.00');

      page.querySelector<HTMLInputElement>('input[value=expedited]')!.click();
      fixture.detectChanges();
      expect(text('caption')).toBe('Expedited price breakdown');
      expect(text('tfoot td')).toBe('$507.00');
    });
  });

  it('applies a price break with one click', () => {
    fillInWorkedExample();
    type('quantity', 9);
    respond(
      makeQuote({ nextPriceBreak: { quantity: 10, discountPercent: 10, perPartCost: '11.52' } }),
    );
    expect(text('app-price-break-nudge')).toMatch(
      /Order 10 and pay \$11\.52 per part\s+\(save 10%\)/,
    );

    page.querySelector<HTMLButtonElement>('app-price-break-nudge button')!.click();
    fixture.detectChanges();
    expect(page.querySelector<HTMLInputElement>('#quantity')!.value).toBe('10');
    expect(page.querySelector('app-price-break-nudge')).toBeNull();
    const request = expectRequest();
    expect(request.request.body.quantity).toBe(10);
    request.flush(makeQuote());
  });

  describe('link', () => {
    it('brings back the same part, lead time and price after a refresh', () => {
      fillInWorkedExample();
      respond();
      page.querySelector<HTMLInputElement>('input[value=expedited]')!.click();
      expect(window.location.search).toBe(
        '?material=aluminium-6061&length=50&width=40&height=20&quantity=25&leadTime=expedited',
      );

      fixture.destroy();
      open();
      const request = expectRequest();
      expect(request.request.body).toEqual(PART);
      request.flush(makeQuote());
      fixture.detectChanges();
      expect(page.querySelector<HTMLSelectElement>('#material')!.value).toBe(PART.material);
      expect(text('tfoot td')).toBe('$507.00');
    });

    it('ignores values it cannot use, and explains the ones that are not allowed', () => {
      window.history.replaceState(
        null,
        '',
        '/?material=gold&length=abc&width=40&height=999&quantity=5&leadTime=never',
      );
      fixture.destroy();
      open();

      expect(page.querySelector<HTMLSelectElement>('#material')!.value).toBe('');
      expect(page.querySelector<HTMLInputElement>('#length')!.value).toBe('');
      expect(errorOf('length')).toBe('Enter the length in mm.');
      expect(errorOf('height')).toBe('Height must be at most 150 mm.');
      expect(page.querySelector<HTMLInputElement>('input[value=standard]')!.checked).toBe(true);
    });
  });

  describe('errors from the API', () => {
    it('shows a field error against its field until the part is edited', () => {
      fillInWorkedExample();
      reject([
        { field: 'dimensionsMm.width', code: 'too_precise', message: 'Too many decimals.' },
        { field: 'quantity', code: 'too_large', message: 'Too many parts.' },
      ]);

      expect(errorOf('width')).toBe('Too many decimals.');
      expect(errorOf('quantity')).toBe('Too many parts.');
      expect(errorOf('length')).toBe('');
      expect(page.querySelector('#width')!.getAttribute('aria-invalid')).toBe('true');
      expect(page.querySelector('[role=alert]')).toBeNull();

      type('width', 41);
      expect(errorOf('width')).toBe('');
      respond();
      expect(cards()[1]).toContain('$338.00');
    });

    it('shows an error for a field it does not know as a general error', () => {
      fillInWorkedExample();
      reject([{ field: 'colour', code: 'invalid', message: 'Colour is not valid.' }]);
      expect(text('[role=alert] p')).toBe('Colour is not valid.');
    });

    it('offers a retry when the service cannot be reached', () => {
      fillInWorkedExample();
      expectRequest().error(new ProgressEvent('error'));
      fixture.detectChanges();
      expect(text('[role=alert] p')).toContain('could not reach the pricing service');

      page.querySelector<HTMLButtonElement>('[role=alert] button')!.click();
      respond();
      expect(page.querySelector('[role=alert]')).toBeNull();
      expect(cards()[1]).toContain('$338.00');
    });
  });
});
