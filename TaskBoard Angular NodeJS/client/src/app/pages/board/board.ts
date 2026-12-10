import { CdkDrag, CdkDragDrop, CdkDragPlaceholder, CdkDropList, CdkDropListGroup, moveItemInArray, transferArrayItem } from '@angular/cdk/drag-drop';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { errorMessage } from '../../core/auth.interceptor';
import { BoardService } from '../../core/board.service';
import { Board, Card, CardChanges, Column } from '../../core/models';
import { AutofocusDirective } from '../../core/autofocus.directive';
import { CardEditor } from './card-editor';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

@Component({
  selector: 'app-board',
  imports: [FormsModule, RouterLink, CdkDropListGroup, CdkDropList, CdkDrag, CdkDragPlaceholder, CardEditor, AutofocusDirective],
  templateUrl: './board.html',
})
export class BoardPage implements OnInit {
  /** Bound from the :id route parameter. */
  readonly id = input.required<string>();

  private readonly api = inject(BoardService);
  private readonly pageTitle = inject(Title);

  protected readonly board = signal<Board | null>(null);
  protected readonly loading = signal(true);
  protected readonly notice = signal('');
  protected readonly search = signal('');
  protected readonly editing = signal<{ card: Card; column: Column } | null>(null);

  protected readonly renamingBoard = signal(false);
  protected readonly renamingColumn = signal<string | null>(null);
  protected readonly addingCardTo = signal<string | null>(null);
  protected readonly addingColumn = signal(false);
  protected draft = '';

  protected readonly totalCards = computed(() =>
    (this.board()?.columns ?? []).reduce((sum, col) => sum + col.cards.length, 0),
  );

  ngOnInit(): void {
    this.load();
  }

  private load(): void {
    this.api.get(this.id()).subscribe({
      next: (board) => {
        this.board.set(board);
        this.pageTitle.setTitle(`${board.title} · TaskBoard`);
        this.loading.set(false);
      },
      error: (err) => {
        this.flash(errorMessage(err, 'Could not load this board'));
        this.loading.set(false);
      },
    });
  }

  /** Columns and cards are mutated in place; this tells Angular the board changed. */
  private touch(): void {
    this.board.update((b) => (b ? { ...b } : b));
  }

  private flash(message: string): void {
    this.notice.set(message);
    setTimeout(() => this.notice() === message && this.notice.set(''), 4000);
  }

  private fail = (err: unknown) => {
    this.flash(errorMessage(err));
    this.load(); // resync with the server after a failed optimistic update
  };

  // ---- search ----

  protected visible(cards: Card[]): Card[] {
    const q = this.search().trim().toLowerCase();
    if (!q) return cards;
    return cards.filter((c) => c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q));
  }

  // ---- drag and drop ----

  protected drop(event: CdkDragDrop<Card[]>, target: Column): void {
    const card: Card = event.item.data;
    if (event.previousContainer === event.container) {
      if (event.previousIndex === event.currentIndex) return;
      moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
    } else {
      transferArrayItem(event.previousContainer.data, event.container.data, event.previousIndex, event.currentIndex);
      card.columnId = target.id;
    }
    this.touch();
    this.api.moveCard(card.id, target.id, event.currentIndex).subscribe({ error: this.fail });
  }

  // ---- board ----

  protected renameBoard(title: string): void {
    const board = this.board();
    this.renamingBoard.set(false);
    title = title.trim();
    if (!board || !title || title === board.title) return;
    board.title = title;
    this.touch();
    this.pageTitle.setTitle(`${title} · TaskBoard`);
    this.api.rename(board.id, title).subscribe({ error: this.fail });
  }

  // ---- columns ----

  protected addColumn(): void {
    const board = this.board();
    const title = this.draft.trim();
    if (!board || !title) return;
    this.api.addColumn(board.id, title).subscribe({
      next: (column) => {
        board.columns.push(column);
        this.draft = '';
        this.touch();
      },
      error: this.fail,
    });
  }

  protected renameColumn(column: Column, title: string): void {
    this.renamingColumn.set(null);
    title = title.trim();
    if (!title || title === column.title) return;
    column.title = title;
    this.touch();
    this.api.renameColumn(column.id, title).subscribe({ error: this.fail });
  }

  protected removeColumn(column: Column): void {
    const board = this.board();
    if (!board) return;
    const count = column.cards.length;
    if (count && !confirm(`Delete "${column.title}" and its ${count} ${count === 1 ? 'card' : 'cards'}?`)) return;
    board.columns = board.columns.filter((c) => c.id !== column.id);
    this.touch();
    this.api.removeColumn(column.id).subscribe({ error: this.fail });
  }

  // ---- cards ----

  protected startAddingCard(column: Column): void {
    this.draft = '';
    this.addingCardTo.set(column.id);
  }

  protected addCard(column: Column): void {
    const title = this.draft.trim();
    if (!title) return;
    this.draft = '';
    this.api.addCard(column.id, title).subscribe({
      next: (card) => {
        column.cards.push(card);
        this.touch();
      },
      error: this.fail,
    });
  }

  protected saveCard(changes: CardChanges): void {
    const current = this.editing();
    if (!current) return;
    Object.assign(current.card, changes);
    this.editing.set(null);
    this.touch();
    this.api.updateCard(current.card.id, changes).subscribe({ error: this.fail });
  }

  protected deleteCard(): void {
    const current = this.editing();
    if (!current) return;
    current.column.cards = current.column.cards.filter((c) => c.id !== current.card.id);
    this.editing.set(null);
    this.touch();
    this.api.removeCard(current.card.id).subscribe({ error: this.fail });
  }

  // ---- display helpers ----

  protected dueLabel(date: string): string {
    const [, m, d] = date.split('-').map(Number);
    return `${MONTHS[m - 1]} ${d}`;
  }

  protected dueState(date: string | null): '' | 'overdue' | 'soon' {
    if (!date) return '';
    const [y, m, d] = date.split('-').map(Number);
    const due = new Date(y, m - 1, d).getTime();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = (due - today.getTime()) / 86_400_000;
    return days < 0 ? 'overdue' : days <= 2 ? 'soon' : '';
  }
}
