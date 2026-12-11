import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonNote,
  IonRefresher,
  IonRefresherContent,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { add, checkmarkCircle, peopleOutline } from 'ionicons/icons';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/http';
import { Attendee, ClassSession, ClassType, Coach } from '../../core/models';
import { dayLabel, timeLabel, Ui } from '../../core/ui';

/** "2026-12-14T18:00" in local time, for <input type="datetime-local">. */
function localInputValue(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

@Component({
  selector: 'app-admin',
  imports: [
    FormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButtons,
    IonButton,
    IonIcon,
    IonModal,
    IonList,
    IonItem,
    IonLabel,
    IonInput,
    IonSelect,
    IonSelectOption,
    IonNote,
    IonRefresher,
    IonRefresherContent,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Staff</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="openCreate()" aria-label="Schedule a class"
            ><ion-icon slot="icon-only" name="add"
          /></ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"
        ><ion-refresher-content
      /></ion-refresher>

      @for (group of groups(); track group.label) {
        <div class="section-title">{{ group.label }}</div>
        @for (s of group.sessions; track s.id) {
          <button class="card row-card" (click)="openAttendees(s)" [class.dimmed]="s.cancelled">
            <div class="color-bar" [style.background]="s.color"></div>
            <div class="info">
              <div class="title">{{ time(s.startsAt) }} · {{ s.name }}</div>
              <div class="muted small">{{ s.coach }} · {{ s.room }}</div>
            </div>
            <div class="fill">
              @if (s.cancelled) {
                <span class="muted small">Cancelled</span>
              } @else {
                <strong>{{ s.capacity - s.spotsLeft }}/{{ s.capacity }}</strong>
                @if (s.waitlisted) {
                  <span class="wait">+{{ s.waitlisted }} waiting</span>
                }
              }
            </div>
          </button>
        }
      } @empty {
        <div class="empty">
          <h2>No upcoming classes</h2>
          <p>Tap + to schedule one.</p>
        </div>
      }

      <!-- Attendees -->
      <ion-modal [isOpen]="!!selected()" (didDismiss)="selected.set(null)">
        <ng-template>
          <ion-header>
            <ion-toolbar>
              <ion-title>{{ selected()?.name }}</ion-title>
              <ion-buttons slot="end"
                ><ion-button (click)="selected.set(null)">Close</ion-button></ion-buttons
              >
            </ion-toolbar>
          </ion-header>
          <ion-content class="ion-padding">
            @if (selected(); as s) {
              <p class="muted">
                {{ day(s.startsAt) }} at {{ time(s.startsAt) }} · {{ s.room }} · {{ s.coach }}
              </p>
              <ion-list lines="full">
                @for (a of attendees(); track a.bookingId) {
                  <ion-item>
                    <ion-label>
                      <h3>{{ a.name }}</h3>
                      <p>{{ a.email }}</p>
                    </ion-label>
                    @if (a.status === 'attended') {
                      <ion-note slot="end" color="success"
                        ><ion-icon name="checkmark-circle" /> Checked in</ion-note
                      >
                    } @else if (a.status === 'waitlisted') {
                      <ion-note slot="end">Waitlist</ion-note>
                    } @else {
                      <ion-button slot="end" size="small" (click)="checkIn(a)">Check in</ion-button>
                    }
                  </ion-item>
                } @empty {
                  <div class="empty">
                    <ion-icon name="people-outline" />
                    <p>Nobody has booked yet.</p>
                  </div>
                }
              </ion-list>
              @if (!s.cancelled) {
                <ion-button
                  expand="block"
                  fill="outline"
                  color="danger"
                  class="cancel-class"
                  (click)="cancelClass(s)"
                  >Cancel this class</ion-button
                >
              }
            }
          </ion-content>
        </ng-template>
      </ion-modal>

      <!-- Schedule a class -->
      <ion-modal [isOpen]="creating()" (didDismiss)="creating.set(false)">
        <ng-template>
          <ion-header>
            <ion-toolbar>
              <ion-buttons slot="start"
                ><ion-button (click)="creating.set(false)">Cancel</ion-button></ion-buttons
              >
              <ion-title>New class</ion-title>
              <ion-buttons slot="end"
                ><ion-button [strong]="true" (click)="create()" [disabled]="saving()"
                  >Save</ion-button
                ></ion-buttons
              >
            </ion-toolbar>
          </ion-header>
          <ion-content class="ion-padding">
            <ion-list class="form">
              <ion-select
                label="Class"
                labelPlacement="floating"
                fill="outline"
                [(ngModel)]="form.classTypeId"
                interface="action-sheet"
              >
                @for (t of classTypes(); track t.id) {
                  <ion-select-option [value]="t.id">{{ t.name }}</ion-select-option>
                }
              </ion-select>
              <ion-select
                label="Coach"
                labelPlacement="floating"
                fill="outline"
                [(ngModel)]="form.coachId"
                interface="action-sheet"
              >
                @for (c of coaches(); track c.id) {
                  <ion-select-option [value]="c.id">{{ c.name }}</ion-select-option>
                }
              </ion-select>
              <ion-input
                label="Starts at"
                labelPlacement="floating"
                fill="outline"
                type="datetime-local"
                [(ngModel)]="form.startsAt"
              />
              <ion-input
                label="Duration (minutes)"
                labelPlacement="floating"
                fill="outline"
                type="number"
                [(ngModel)]="form.durationMinutes"
                min="15"
                max="180"
              />
              <ion-input
                label="Capacity"
                labelPlacement="floating"
                fill="outline"
                type="number"
                [(ngModel)]="form.capacity"
                min="1"
                max="60"
              />
              <ion-input
                label="Room"
                labelPlacement="floating"
                fill="outline"
                [(ngModel)]="form.room"
                maxlength="40"
              />
              @if (formError()) {
                <ion-note color="danger" role="alert">{{ formError() }}</ion-note>
              }
            </ion-list>
          </ion-content>
        </ng-template>
      </ion-modal>
    </ion-content>
  `,
  styles: `
    .row-card {
      display: flex;
      align-items: center;
      gap: 12px;
      width: calc(100% - 32px);
      border: none;
      text-align: left;
      font: inherit;
      color: inherit;
      cursor: pointer;
    }
    .row-card.dimmed {
      opacity: 0.55;
    }
    .info {
      flex: 1;
      min-width: 0;
    }
    .title {
      font-weight: 700;
    }
    .small {
      font-size: 13px;
    }
    .fill {
      text-align: right;
      display: flex;
      flex-direction: column;
    }
    .fill strong {
      font-size: 17px;
    }
    .wait {
      font-size: 12px;
      color: #f59e0b;
      font-weight: 600;
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 14px;
      background: transparent;
    }
    .cancel-class {
      margin-top: 24px;
    }
  `,
})
export class AdminPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly ui = inject(Ui);

  protected readonly sessions = signal<ClassSession[]>([]);
  protected readonly selected = signal<ClassSession | null>(null);
  protected readonly attendees = signal<Attendee[]>([]);
  protected readonly creating = signal(false);
  protected readonly saving = signal(false);
  protected readonly formError = signal('');
  protected readonly classTypes = signal<ClassType[]>([]);
  protected readonly coaches = signal<Coach[]>([]);
  protected form = {
    classTypeId: 0,
    coachId: 0,
    startsAt: '',
    durationMinutes: 45,
    capacity: 12,
    room: '',
  };

  protected readonly day = (iso: string) => dayLabel(new Date(iso));
  protected readonly time = timeLabel;

  /** Classes from the last hour onwards, grouped by day. */
  protected readonly groups = computed(() => {
    const cutoff = Date.now() - 60 * 60 * 1000;
    const groups: { label: string; sessions: ClassSession[] }[] = [];
    for (const s of this.sessions().filter((x) => new Date(x.startsAt).getTime() > cutoff)) {
      const label = this.day(s.startsAt);
      const g = groups.at(-1);
      if (g?.label === label) g.sessions.push(s);
      else groups.push({ label, sessions: [s] });
    }
    return groups;
  });

  constructor() {
    addIcons({ add, checkmarkCircle, peopleOutline });
  }

  ngOnInit() {
    void this.load();
  }

  async load() {
    try {
      const from = new Date();
      from.setHours(0, 0, 0, 0);
      this.sessions.set(await this.api.schedule(from, new Date(from.getTime() + 8 * 86_400_000)));
    } catch (err) {
      await this.ui.toast(errorMessage(err), 'danger');
    }
  }

  protected async refresh(event: CustomEvent) {
    await this.load();
    (event.target as HTMLIonRefresherElement).complete();
  }

  protected async openAttendees(s: ClassSession) {
    this.attendees.set([]);
    this.selected.set(s);
    try {
      this.attendees.set(await this.api.attendees(s.id));
    } catch (err) {
      await this.ui.toast(errorMessage(err), 'danger');
    }
  }

  protected async checkIn(a: Attendee) {
    try {
      await this.api.checkIn(a.bookingId);
      this.attendees.update((list) =>
        list.map((x) => (x.bookingId === a.bookingId ? { ...x, status: 'attended' } : x)),
      );
      await this.ui.success();
    } catch (err) {
      await this.ui.toast(errorMessage(err), 'danger');
    }
  }

  protected async cancelClass(s: ClassSession) {
    const booked = s.capacity - s.spotsLeft + s.waitlisted;
    const ok = await this.ui.confirm(
      'Cancel this class?',
      `${s.name} at ${this.time(s.startsAt)}. ${booked} member(s) will be notified.`,
      'Cancel class',
      true,
    );
    if (!ok) return;
    try {
      const res = await this.api.cancelSession(s.id);
      this.selected.set(null);
      await this.ui.toast(`Class cancelled. ${res.notified} member(s) notified.`);
      await this.load();
    } catch (err) {
      await this.ui.toast(errorMessage(err), 'danger');
    }
  }

  protected async openCreate() {
    this.formError.set('');
    if (!this.classTypes().length) {
      const [types, coaches] = await Promise.all([this.api.classTypes(), this.api.coaches()]);
      this.classTypes.set(types);
      this.coaches.set(coaches);
    }
    const start = new Date();
    start.setDate(start.getDate() + 1);
    start.setHours(18, 0, 0, 0);
    this.form = {
      classTypeId: this.classTypes()[0]?.id ?? 0,
      coachId: this.coaches()[0]?.id ?? 0,
      startsAt: localInputValue(start),
      durationMinutes: 45,
      capacity: 12,
      room: 'Studio A',
    };
    this.creating.set(true);
  }

  protected async create() {
    this.saving.set(true);
    this.formError.set('');
    try {
      await this.api.createSession({
        classTypeId: Number(this.form.classTypeId),
        coachId: Number(this.form.coachId),
        startsAt: new Date(this.form.startsAt).toISOString(),
        durationMinutes: Number(this.form.durationMinutes),
        capacity: Number(this.form.capacity),
        room: this.form.room,
      });
      this.creating.set(false);
      await this.ui.toast('Class scheduled', 'success');
      await this.load();
    } catch (err) {
      this.formError.set(errorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
