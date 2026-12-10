import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../../core/auth.interceptor';
import { BoardService } from '../../core/board.service';
import { BoardSummary } from '../../core/models';

@Component({
  selector: 'app-boards',
  imports: [FormsModule, RouterLink, DatePipe],
  templateUrl: './boards.html',
})
export class BoardsPage implements OnInit {
  private readonly api = inject(BoardService);
  private readonly router = inject(Router);

  protected readonly boards = signal<BoardSummary[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected newTitle = '';

  ngOnInit(): void {
    this.api.list().subscribe({
      next: (boards) => {
        this.boards.set(boards);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(errorMessage(err, 'Could not load your boards'));
        this.loading.set(false);
      },
    });
  }

  protected create(): void {
    const title = this.newTitle.trim();
    if (!title) return;
    this.api.create(title).subscribe({
      next: (board) => this.router.navigate(['/boards', board.id]),
      error: (err) => this.error.set(errorMessage(err)),
    });
  }

  protected remove(board: BoardSummary, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (!confirm(`Delete "${board.title}" and all of its cards?`)) return;
    this.api.remove(board.id).subscribe({
      next: () => this.boards.update((list) => list.filter((b) => b.id !== board.id)),
      error: (err) => this.error.set(errorMessage(err)),
    });
  }

  protected progress(board: BoardSummary): number {
    return board.cardCount ? Math.round((board.doneCount / board.cardCount) * 100) : 0;
  }
}
