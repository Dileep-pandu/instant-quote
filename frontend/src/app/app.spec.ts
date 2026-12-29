import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { App } from './app';
import { CATALOGUE } from './testing';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let page: HTMLElement;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(App);
    page = fixture.nativeElement;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  it('shows the form once the catalogue has loaded', () => {
    expect(page.textContent).toContain('Loading materials');

    http.expectOne('/api/catalogue').flush(CATALOGUE);
    fixture.detectChanges();
    const options = [...page.querySelectorAll('#material option')].map((o) => o.textContent);
    expect(options).toEqual(['Choose a material', 'Aluminium 6061', 'POM (Delrin)']);
  });

  it('lets the customer retry when the catalogue fails to load', () => {
    http.expectOne('/api/catalogue').error(new ProgressEvent('error'));
    fixture.detectChanges();
    page.querySelector<HTMLButtonElement>('[role=alert] button')!.click();
    http.expectOne('/api/catalogue').flush(CATALOGUE);
    fixture.detectChanges();
    expect(page.querySelector('form')).not.toBeNull();
  });
});
