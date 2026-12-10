import { Component, OnInit, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Card, CardChanges, LABELS, Label } from '../../core/models';

/** Modal dialog for editing a card's details. */
@Component({
  selector: 'app-card-editor',
  imports: [FormsModule],
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div class="backdrop" (click)="closed.emit()"></div>
    <form class="dialog" role="dialog" aria-modal="true" aria-label="Edit card" (ngSubmit)="save()">
      <div class="dialog-head">
        <input class="title-input" name="title" [(ngModel)]="title" required maxlength="120" aria-label="Card title" />
        <button type="button" class="icon-btn" (click)="closed.emit()" aria-label="Close">✕</button>
      </div>
      <p class="muted small">in <strong>{{ columnTitle() }}</strong></p>

      <label>
        Description
        <textarea name="description" [(ngModel)]="description" rows="5" maxlength="2000" placeholder="Add more detail…"></textarea>
      </label>

      <div class="field">
        <span>Label</span>
        <div class="label-picker">
          @for (l of labels; track l) {
            <button
              type="button"
              [class]="'swatch label-' + l"
              [class.selected]="label === l"
              (click)="label = l"
              [attr.aria-label]="l === 'none' ? 'No label' : l + ' label'"
              [attr.aria-pressed]="label === l"
            ></button>
          }
        </div>
      </div>

      <label>
        Due date
        <input type="date" name="dueDate" [(ngModel)]="dueDate" />
      </label>

      <div class="dialog-actions">
        <button type="button" class="btn danger" (click)="deleted.emit()">Delete card</button>
        <span class="spacer"></span>
        <button type="button" class="btn ghost" (click)="closed.emit()">Cancel</button>
        <button type="submit" class="btn primary" [disabled]="!title.trim()">Save</button>
      </div>
    </form>
  `,
})
export class CardEditor implements OnInit {
  readonly card = input.required<Card>();
  readonly columnTitle = input('');
  readonly saved = output<CardChanges>();
  readonly deleted = output<void>();
  readonly closed = output<void>();

  protected readonly labels = LABELS;
  protected title = '';
  protected description = '';
  protected label: Label = 'none';
  protected dueDate = '';

  ngOnInit(): void {
    const card = this.card();
    this.title = card.title;
    this.description = card.description;
    this.label = card.label;
    this.dueDate = card.dueDate ?? '';
  }

  protected save(): void {
    if (!this.title.trim()) return;
    this.saved.emit({
      title: this.title.trim(),
      description: this.description,
      label: this.label,
      dueDate: this.dueDate || null,
    });
  }
}
