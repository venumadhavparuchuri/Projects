import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    title: 'Sign in · TaskBoard',
    loadComponent: () => import('./pages/login/login').then((m) => m.LoginPage),
  },
  {
    path: 'boards',
    canActivate: [authGuard],
    title: 'Your boards · TaskBoard',
    loadComponent: () => import('./pages/boards/boards').then((m) => m.BoardsPage),
  },
  {
    path: 'boards/:id',
    canActivate: [authGuard],
    title: 'Board · TaskBoard',
    loadComponent: () => import('./pages/board/board').then((m) => m.BoardPage),
  },
  { path: '', pathMatch: 'full', redirectTo: 'boards' },
  { path: '**', redirectTo: 'boards' },
];
