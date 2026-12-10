export interface User {
  id: string;
  name: string;
  email: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export type Label = 'none' | 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple';

export const LABELS: Label[] = ['none', 'red', 'orange', 'yellow', 'green', 'blue', 'purple'];

export interface Card {
  id: string;
  columnId: string;
  title: string;
  description: string;
  label: Label;
  dueDate: string | null;
  position: number;
}

export interface Column {
  id: string;
  boardId: string;
  title: string;
  position: number;
  cards: Card[];
}

export interface BoardSummary {
  id: string;
  title: string;
  updatedAt: string;
  cardCount: number;
  doneCount: number;
}

export interface Board {
  id: string;
  title: string;
  updatedAt: string;
  columns: Column[];
}

export type CardChanges = Partial<Pick<Card, 'title' | 'description' | 'label' | 'dueDate'>>;
