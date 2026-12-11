import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonLabel,
  IonRefresher,
  IonRefresherContent,
  IonSegment,
  IonSegmentButton,
  IonSkeletonText,
  IonTitle,
  IonToolbar,
  ViewWillEnter,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  calendarClearOutline,
  checkmarkDoneCircle,
  hourglassOutline,
  sparkles,
} from 'ionicons/icons';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/http';
import { Booking, MyBookings } from '../../core/models';
import { dayLabel, timeLabel, Ui } from '../../core/ui';

@Component({
  selector: 'app-bookings',
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonButton,
    IonIcon,
    IonRefresher,
    IonRefresherContent,
    IonSkeletonText,
    RouterLink,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>My classes</ion-title>
      </ion-toolbar>
      <ion-toolbar>
        <ion-segment [value]="tab()" (ionChange)="tab.set($any($event.detail.value))">
          <ion-segment-button value="upcoming"
            ><ion-label
              >Upcoming ({{ data()?.upcoming?.length ?? 0 }})</ion-label
            ></ion-segment-button
          >
          <ion-segment-button value="past"><ion-label>History</ion-label></ion-segment-button>
        </ion-segment>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"
        ><ion-refresher-content
      /></ion-refresher>

      @if (!data()) {
        <div style="height: 16px"></div>
        @for (i of [1, 2]; track i) {
          <div class="card">
            <ion-skeleton-text animated style="width: 50%; height: 18px" /><ion-skeleton-text
              animated
              style="width: 70%"
            />
          </div>
        }
      } @else {
        @let list = tab() === 'upcoming' ? data()!.upcoming : data()!.past;
        <div style="height: 16px"></div>
        @for (b of list; track b.id) {
          <article class="card booking">
            <div class="color-bar" [style.background]="b.session.color"></div>
            <div class="info">
              <div class="when">{{ day(b.session.startsAt) }} · {{ time(b.session.startsAt) }}</div>
              <h2>{{ b.session.name }}</h2>
              <div class="muted small">
                {{ b.session.coach }} · {{ b.session.room }} · {{ b.session.durationMinutes }} min
              </div>

              <div class="row">
                @switch (b.status) {
                  @case ('confirmed') {
                    <span class="status confirmed">
                      @if (b.promotedAt) {
                        <ion-icon name="sparkles" /> Moved off waitlist
                      } @else {
                        Confirmed
                      }
                    </span>
                  }
                  @case ('waitlisted') {
                    <span class="status waiting"
                      ><ion-icon name="hourglass-outline" /> #{{ b.waitlistPosition }} on
                      waitlist</span
                    >
                  }
                  @case ('attended') {
                    <span class="status attended"
                      ><ion-icon name="checkmark-done-circle" /> Attended</span
                    >
                  }
                  @default {
                    <span class="status muted">{{ b.status }}</span>
                  }
                }
                @if (tab() === 'upcoming') {
                  @if (b.canCancel) {
                    <ion-button size="small" fill="clear" color="danger" (click)="cancel(b)">
                      {{ b.status === 'waitlisted' ? 'Leave waitlist' : 'Cancel' }}
                    </ion-button>
                  } @else if (b.status === 'confirmed') {
                    <span class="muted small">Too late to cancel</span>
                  }
                }
              </div>
            </div>
          </article>
        } @empty {
          <div class="empty">
            <ion-icon name="calendar-clear-outline" />
            <h2>{{ tab() === 'upcoming' ? 'No classes booked' : 'No history yet' }}</h2>
            @if (tab() === 'upcoming') {
              <p>Find a class you like and book a spot.</p>
              <ion-button routerLink="/tabs/schedule">Browse the schedule</ion-button>
            }
          </div>
        }
        @if (tab() === 'upcoming' && data()!.upcoming.length) {
          <p class="muted small note">
            Classes can be cancelled up to 1 hour before they start. If you cancel, the first person
            on the waitlist gets your spot.
          </p>
        }
      }
    </ion-content>
  `,
  styles: `
    .booking {
      display: flex;
      gap: 12px;
    }
    .info {
      flex: 1;
      min-width: 0;
    }
    .when {
      font-size: 13px;
      font-weight: 600;
      color: var(--ion-color-primary);
    }
    h2 {
      font-size: 18px;
      font-weight: 700;
      margin: 2px 0 4px;
    }
    .small {
      font-size: 13px;
    }
    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-top: 8px;
      min-height: 32px;
    }
    .status {
      font-size: 14px;
      font-weight: 700;
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .status.muted {
      text-transform: capitalize;
    }
    .confirmed {
      color: #10b981;
    }
    .waiting {
      color: #f59e0b;
    }
    .attended {
      color: var(--ion-color-primary);
    }
    .note {
      margin: 8px 20px 24px;
      line-height: 1.5;
    }
  `,
})
export class BookingsPage implements ViewWillEnter {
  private readonly api = inject(ApiService);
  private readonly ui = inject(Ui);

  protected readonly tab = signal<'upcoming' | 'past'>('upcoming');
  protected readonly data = signal<MyBookings | null>(null);
  protected readonly day = (iso: string) => dayLabel(new Date(iso));
  protected readonly time = timeLabel;

  constructor() {
    addIcons({ calendarClearOutline, checkmarkDoneCircle, hourglassOutline, sparkles });
  }

  ionViewWillEnter() {
    void this.load();
  }

  async load() {
    try {
      this.data.set(await this.api.myBookings());
    } catch (err) {
      await this.ui.toast(errorMessage(err), 'danger');
    }
  }

  protected async refresh(event: CustomEvent) {
    await this.load();
    (event.target as HTMLIonRefresherElement).complete();
  }

  protected async cancel(b: Booking) {
    const leaving = b.status === 'waitlisted';
    const ok = await this.ui.confirm(
      leaving ? 'Leave the waitlist?' : 'Cancel this booking?',
      `${b.session.name} on ${this.day(b.session.startsAt)} at ${this.time(b.session.startsAt)}.${leaving ? '' : ' Your spot will go to the next person on the waitlist.'}`,
      leaving ? 'Leave' : 'Cancel booking',
      true,
    );
    if (!ok) return;
    try {
      await this.api.cancelBooking(b.id);
      await this.ui.toast(leaving ? 'You left the waitlist' : 'Booking cancelled');
      await this.load();
    } catch (err) {
      await this.ui.toast(errorMessage(err), 'danger');
    }
  }
}
