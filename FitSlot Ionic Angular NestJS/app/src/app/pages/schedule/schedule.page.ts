import { Component, computed, inject, OnInit, signal } from '@angular/core';
import {
  IonButton,
  IonChip,
  IonContent,
  IonHeader,
  IonIcon,
  IonRefresher,
  IonRefresherContent,
  IonSkeletonText,
  IonTitle,
  IonToolbar,
  ViewWillEnter,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  checkmarkCircle,
  flame,
  hourglassOutline,
  locationOutline,
  personOutline,
  timeOutline,
} from 'ionicons/icons';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/http';
import { ClassSession } from '../../core/models';
import { dayLabel, timeLabel, Ui } from '../../core/ui';

const INTENSITY_LABEL = { low: 'Easy', medium: 'Moderate', high: 'Intense' } as const;

@Component({
  selector: 'app-schedule',
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButton,
    IonIcon,
    IonChip,
    IonRefresher,
    IonRefresherContent,
    IonSkeletonText,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Schedule</ion-title>
      </ion-toolbar>
      <ion-toolbar class="days-bar">
        <div class="days" role="tablist" aria-label="Choose a day">
          @for (d of days; track d.key) {
            <button
              class="day"
              role="tab"
              [class.active]="d.key === selectedDay()"
              [attr.aria-selected]="d.key === selectedDay()"
              (click)="selectedDay.set(d.key)"
            >
              <span class="dow">{{ d.weekday }}</span>
              <span class="num">{{ d.date }}</span>
            </button>
          }
        </div>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)">
        <ion-refresher-content />
      </ion-refresher>

      <div class="section-title">{{ selectedLabel() }}</div>

      @if (loading()) {
        @for (i of [1, 2, 3]; track i) {
          <div class="card">
            <ion-skeleton-text animated style="width: 60%; height: 18px" /><ion-skeleton-text
              animated
              style="width: 40%"
            />
          </div>
        }
      } @else if (error()) {
        <div class="empty">
          <h2>Couldn't load the schedule</h2>
          <p>{{ error() }}</p>
          <ion-button fill="outline" (click)="load()">Try again</ion-button>
        </div>
      } @else {
        @for (s of visible(); track s.id) {
          <article class="card session" [class.past]="isPast(s)" [class.dimmed]="s.cancelled">
            <div class="color-bar" [style.background]="s.color"></div>
            <div class="info">
              <div class="top">
                <span class="time">{{ time(s.startsAt) }}</span>
                <span class="muted">· {{ s.durationMinutes }} min</span>
                <ion-chip class="intensity" [class]="'intensity ' + s.intensity">
                  <ion-icon name="flame" />{{ intensityLabel[s.intensity] }}
                </ion-chip>
              </div>
              <h2>{{ s.name }}</h2>
              <div class="meta muted">
                <span><ion-icon name="person-outline" /> {{ s.coach }}</span>
                <span><ion-icon name="location-outline" /> {{ s.room }}</span>
              </div>
              <div class="bottom">
                @if (s.cancelled) {
                  <span class="spots full">Cancelled</span>
                } @else if (s.spotsLeft > 0) {
                  <span class="spots" [class.low]="s.spotsLeft <= 3"
                    >{{ s.spotsLeft }} of {{ s.capacity }} spots left</span
                  >
                } @else {
                  <span class="spots full">Full · {{ s.waitlisted }} waiting</span>
                }
                @if (s.myBooking?.status === 'confirmed' || s.myBooking?.status === 'attended') {
                  <span class="booked"><ion-icon name="checkmark-circle" /> Booked</span>
                } @else if (s.myBooking?.status === 'waitlisted') {
                  <span class="waiting"><ion-icon name="hourglass-outline" /> On waitlist</span>
                } @else if (!s.cancelled && !isPast(s)) {
                  <ion-button
                    size="small"
                    [fill]="s.spotsLeft > 0 ? 'solid' : 'outline'"
                    [disabled]="busyId() === s.id"
                    (click)="book(s)"
                  >
                    {{ s.spotsLeft > 0 ? 'Book' : 'Join waitlist' }}
                  </ion-button>
                }
              </div>
            </div>
          </article>
        } @empty {
          <div class="empty">
            <ion-icon name="time-outline" />
            <h2>No classes this day</h2>
            <p>Pick another day above.</p>
          </div>
        }
      }
    </ion-content>
  `,
  styles: `
    .days-bar {
      --min-height: 0;
    }
    .days {
      display: flex;
      gap: 8px;
      overflow-x: auto;
      padding: 4px 12px 10px;
      scrollbar-width: none;
    }
    .day {
      flex: 1 0 44px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      padding: 8px 0;
      border-radius: 14px;
      background: var(--ion-color-step-100, #eef0f5);
      color: var(--ion-text-color);
      border: none;
      font: inherit;
      cursor: pointer;
    }
    .day.active {
      background: var(--ion-color-primary);
      color: var(--ion-color-primary-contrast);
    }
    .dow {
      font-size: 11px;
      text-transform: uppercase;
      opacity: 0.8;
    }
    .num {
      font-size: 17px;
      font-weight: 700;
    }
    .session {
      display: flex;
      gap: 12px;
    }
    .session.past {
      opacity: 0.55;
    }
    .session.dimmed h2 {
      text-decoration: line-through;
    }
    .info {
      flex: 1;
      min-width: 0;
    }
    .top {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 14px;
    }
    .time {
      font-weight: 700;
    }
    .intensity {
      margin: 0 0 0 auto;
      height: 24px;
      font-size: 12px;
      --background: transparent;
      padding: 0 8px;
    }
    .intensity ion-icon {
      font-size: 14px;
      margin: 0 4px 0 0;
    }
    .intensity.low {
      color: #10b981;
    }
    .intensity.medium {
      color: #f59e0b;
    }
    .intensity.high {
      color: #ef4444;
    }
    h2 {
      font-size: 18px;
      font-weight: 700;
      margin: 4px 0;
    }
    .meta {
      display: flex;
      gap: 14px;
      font-size: 13px;
    }
    .meta ion-icon {
      vertical-align: -2px;
    }
    .bottom {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-top: 10px;
      min-height: 32px;
    }
    .spots {
      font-size: 13px;
      font-weight: 600;
      color: #10b981;
    }
    .spots.low {
      color: #f59e0b;
    }
    .spots.full {
      color: var(--ion-color-medium);
    }
    .booked,
    .waiting {
      font-size: 14px;
      font-weight: 700;
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .booked {
      color: var(--ion-color-primary);
    }
    .waiting {
      color: #f59e0b;
    }
  `,
})
export class SchedulePage implements OnInit, ViewWillEnter {
  private readonly api = inject(ApiService);
  private readonly ui = inject(Ui);

  protected readonly intensityLabel = INTENSITY_LABEL;
  protected readonly sessions = signal<ClassSession[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly busyId = signal<number | null>(null);

  protected readonly days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + i);
    return {
      key: d.toDateString(),
      weekday: i === 0 ? 'Today' : d.toLocaleDateString(undefined, { weekday: 'short' }),
      date: d.getDate(),
      start: d,
    };
  });
  protected readonly selectedDay = signal(this.days[0].key);
  protected readonly selectedLabel = computed(() =>
    dayLabel(this.days.find((d) => d.key === this.selectedDay())!.start),
  );
  protected readonly visible = computed(() =>
    this.sessions().filter((s) => new Date(s.startsAt).toDateString() === this.selectedDay()),
  );

  constructor() {
    addIcons({
      checkmarkCircle,
      flame,
      hourglassOutline,
      locationOutline,
      personOutline,
      timeOutline,
    });
  }

  ngOnInit() {
    void this.load();
  }

  /** Refresh when coming back to the tab, e.g. after cancelling a booking elsewhere. */
  ionViewWillEnter() {
    if (!this.loading()) void this.load(false);
  }

  protected time = timeLabel;

  protected isPast(s: ClassSession) {
    return new Date(s.startsAt) <= new Date();
  }

  async load(showSpinner = true) {
    if (showSpinner) this.loading.set(true);
    this.error.set('');
    try {
      const from = this.days[0].start;
      const to = new Date(this.days[6].start.getTime() + 86_400_000);
      this.sessions.set(await this.api.schedule(from, to));
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  protected async refresh(event: CustomEvent) {
    await this.load(false);
    (event.target as HTMLIonRefresherElement).complete();
  }

  protected async book(s: ClassSession) {
    this.busyId.set(s.id);
    try {
      const booking = await this.api.book(s.id);
      await this.ui.success();
      await this.ui.toast(
        booking.status === 'confirmed'
          ? `You're booked into ${s.name}`
          : `You're #${booking.waitlistPosition} on the waitlist for ${s.name}`,
        'success',
      );
      await this.load(false);
    } catch (err) {
      await this.ui.toast(errorMessage(err), 'danger');
    } finally {
      this.busyId.set(null);
    }
  }
}
