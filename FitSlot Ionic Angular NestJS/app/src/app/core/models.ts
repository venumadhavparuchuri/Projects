export type Role = 'member' | 'admin';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export type Intensity = 'low' | 'medium' | 'high';
export type BookingStatus = 'confirmed' | 'waitlisted' | 'cancelled' | 'attended';

export interface ClassSession {
  id: number;
  name: string;
  description: string;
  intensity: Intensity;
  color: string;
  coach: string;
  startsAt: string;
  durationMinutes: number;
  room: string;
  capacity: number;
  spotsLeft: number;
  waitlisted: number;
  cancelled: boolean;
  myBooking: { id: number; status: BookingStatus } | null;
}

export interface Booking {
  id: number;
  status: BookingStatus;
  waitlistPosition: number | null;
  promotedAt: string | null;
  canCancel: boolean;
  session: {
    id: number;
    name: string;
    color: string;
    coach: string;
    startsAt: string;
    durationMinutes: number;
    room: string;
    cancelled: boolean;
  };
}

export interface MyBookings {
  upcoming: Booking[];
  past: Booking[];
}

export interface Stats {
  attendedTotal: number;
  attendedThisMonth: number;
  upcoming: number;
  waitlisted: number;
  favouriteClass: string | null;
}

export interface AppNotification {
  id: number;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface Attendee {
  bookingId: number;
  status: BookingStatus;
  name: string;
  email: string;
  checkedInAt: string | null;
}

export interface ClassType {
  id: number;
  name: string;
  intensity: Intensity;
  color: string;
}

export interface Coach {
  id: number;
  name: string;
}
