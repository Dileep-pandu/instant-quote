import { TestBed } from '@angular/core/testing';

import { App } from './app';

describe('App', () => {
  it('shows the page title', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('h1').textContent).toBe('Instant quote');
  });
});
