import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/** Adds the JWT to API requests and signs the user out when the server rejects it. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.token();
  const isAuthCall = /\/auth\/(login|register)$/.test(req.url);
  const request =
    token && !isAuthCall ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(request).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && !isAuthCall) void auth.logout();
      return throwError(() => err);
    }),
  );
};

/** Turns an HTTP error into a message for the user (NestJS sends `message` as a string or a list). */
export function errorMessage(
  err: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return "Can't reach the server. Check your connection.";
    if (err.status === 429) return 'Too many attempts. Please wait a minute and try again.';
    const m = err.error?.message;
    if (Array.isArray(m)) return m[0];
    if (typeof m === 'string') return m;
  }
  return fallback;
}

// Guards inject everything they need before the first await: inject() only works synchronously.
export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.restore();
  return auth.isLoggedIn() ? true : router.createUrlTree(['/login']);
};

export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.restore();
  return auth.isLoggedIn() ? router.createUrlTree(['/tabs/schedule']) : true;
};

export const staffGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.restore();
  return auth.isStaff() ? true : router.createUrlTree(['/tabs/schedule']);
};
