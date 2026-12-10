import { Directive, ElementRef, afterNextRender, inject } from '@angular/core';

/** Focuses (and selects) an input as soon as it appears, e.g. when switching to inline edit mode. */
@Directive({ selector: '[appAutofocus]' })
export class AutofocusDirective {
  constructor() {
    const el = inject<ElementRef<HTMLInputElement | HTMLTextAreaElement>>(ElementRef).nativeElement;
    afterNextRender(() => {
      el.focus();
      el.select?.();
    });
  }
}
