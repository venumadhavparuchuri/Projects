import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Board, BoardSummary, Card, CardChanges, Column } from './models';

@Injectable({ providedIn: 'root' })
export class BoardService {
  private readonly http = inject(HttpClient);

  list(): Observable<BoardSummary[]> {
    return this.http.get<BoardSummary[]>('/api/boards');
  }

  get(id: string): Observable<Board> {
    return this.http.get<Board>(`/api/boards/${id}`);
  }

  create(title: string): Observable<Board> {
    return this.http.post<Board>('/api/boards', { title });
  }

  rename(id: string, title: string): Observable<Board> {
    return this.http.patch<Board>(`/api/boards/${id}`, { title });
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`/api/boards/${id}`);
  }

  addColumn(boardId: string, title: string): Observable<Column> {
    return this.http.post<Column>(`/api/boards/${boardId}/columns`, { title });
  }

  renameColumn(id: string, title: string): Observable<Column> {
    return this.http.patch<Column>(`/api/columns/${id}`, { title });
  }

  removeColumn(id: string): Observable<void> {
    return this.http.delete<void>(`/api/columns/${id}`);
  }

  addCard(columnId: string, title: string): Observable<Card> {
    return this.http.post<Card>(`/api/columns/${columnId}/cards`, { title });
  }

  updateCard(id: string, changes: CardChanges): Observable<Card> {
    return this.http.patch<Card>(`/api/cards/${id}`, changes);
  }

  moveCard(id: string, columnId: string, position: number): Observable<Card> {
    return this.http.post<Card>(`/api/cards/${id}/move`, { columnId, position });
  }

  removeCard(id: string): Observable<void> {
    return this.http.delete<void>(`/api/cards/${id}`);
  }
}
