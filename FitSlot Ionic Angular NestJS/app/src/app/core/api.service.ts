import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './config';
import {
  AppNotification,
  Attendee,
  Booking,
  ClassSession,
  ClassType,
  Coach,
  MyBookings,
  Stats,
} from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  /** Unread notification count, shown as a badge on the Profile tab. */
  readonly unread = signal(0);

  private get<T>(path: string, params?: HttpParams) {
    return firstValueFrom(this.http.get<T>(`${API_URL}${path}`, { params }));
  }

  schedule(from: Date, to: Date) {
    const params = new HttpParams().set('from', from.toISOString()).set('to', to.toISOString());
    return this.get<ClassSession[]>('/sessions', params);
  }

  book(sessionId: number) {
    return firstValueFrom(this.http.post<Booking>(`${API_URL}/sessions/${sessionId}/book`, {}));
  }

  cancelBooking(bookingId: number) {
    return firstValueFrom(this.http.delete<Booking>(`${API_URL}/bookings/${bookingId}`));
  }

  myBookings() {
    return this.get<MyBookings>('/me/bookings');
  }

  stats() {
    return this.get<Stats>('/me/stats');
  }

  async notifications() {
    const res = await this.get<{ unread: number; items: AppNotification[] }>('/me/notifications');
    this.unread.set(res.unread);
    return res;
  }

  async markAllRead() {
    await firstValueFrom(this.http.post(`${API_URL}/me/notifications/read-all`, {}));
    this.unread.set(0);
  }

  // ---- staff ----

  classTypes() {
    return this.get<ClassType[]>('/class-types');
  }

  coaches() {
    return this.get<Coach[]>('/coaches');
  }

  createSession(body: {
    classTypeId: number;
    coachId: number;
    startsAt: string;
    durationMinutes: number;
    capacity: number;
    room: string;
  }) {
    return firstValueFrom(this.http.post(`${API_URL}/admin/sessions`, body));
  }

  cancelSession(id: number) {
    return firstValueFrom(
      this.http.delete<{ notified: number }>(`${API_URL}/admin/sessions/${id}`),
    );
  }

  attendees(sessionId: number) {
    return this.get<Attendee[]>(`/admin/sessions/${sessionId}/attendees`);
  }

  checkIn(bookingId: number) {
    return firstValueFrom(
      this.http.post<Booking>(`${API_URL}/admin/bookings/${bookingId}/check-in`, {}),
    );
  }
}
