import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
  ViewWillEnter,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { logOutOutline, notificationsOutline } from 'ionicons/icons';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/http';
import { AppNotification, Stats } from '../../core/models';
import { Ui } from '../../core/ui';

@Component({
  selector: 'app-profile',
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonButtons, IonIcon, DatePipe],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Profile</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="auth.logout()" aria-label="Sign out"
            ><ion-icon slot="icon-only" name="log-out-outline"
          /></ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      @if (auth.user(); as user) {
        <div class="hero">
          <div class="avatar">{{ initials() }}</div>
          <h1>{{ user.name }}</h1>
          <p class="muted">{{ user.email }}{{ user.role === 'admin' ? ' · Staff' : '' }}</p>
        </div>
      }

      @if (stats(); as s) {
        <div class="stats">
          <div class="stat">
            <strong>{{ s.attendedThisMonth }}</strong
            ><span>this month</span>
          </div>
          <div class="stat">
            <strong>{{ s.attendedTotal }}</strong
            ><span>classes attended</span>
          </div>
          <div class="stat">
            <strong>{{ s.upcoming }}</strong
            ><span>booked</span>
          </div>
          <div class="stat">
            <strong>{{ s.waitlisted }}</strong
            ><span>waitlisted</span>
          </div>
        </div>
        @if (s.favouriteClass) {
          <p class="favourite">
            Favourite class: <strong>{{ s.favouriteClass }}</strong>
          </p>
        }
      }

      <div class="section-title row">
        <span>Notifications</span>
        @if (api.unread() > 0) {
          <ion-button size="small" fill="clear" (click)="markAllRead()">Mark all read</ion-button>
        }
      </div>
      @for (n of notifications(); track n.id) {
        <div class="card note" [class.unread]="!n.read">
          <div class="note-title">{{ n.title }}</div>
          <div class="muted">{{ n.body }}</div>
          <div class="muted time">{{ n.createdAt | date: 'MMM d, h:mm a' }}</div>
        </div>
      } @empty {
        <div class="empty small">
          <ion-icon name="notifications-outline" />
          <p>We'll let you know when you get off a waitlist or a class changes.</p>
        </div>
      }
    </ion-content>
  `,
  styles: `
    .hero {
      text-align: center;
      padding: 24px 16px 8px;
    }
    .avatar {
      width: 72px;
      height: 72px;
      border-radius: 50%;
      margin: 0 auto;
      display: grid;
      place-items: center;
      background: var(--ion-color-primary);
      color: var(--ion-color-primary-contrast);
      font-size: 26px;
      font-weight: 800;
    }
    .hero h1 {
      font-size: 22px;
      font-weight: 800;
      margin: 12px 0 2px;
    }
    .hero p {
      margin: 0;
    }
    .stats {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin: 20px 16px 0;
    }
    .stat {
      background: var(--ion-item-background, #fff);
      border-radius: 14px;
      padding: 12px 6px;
      text-align: center;
      box-shadow: 0 1px 2px rgb(16 24 40 / 6%);
    }
    .stat strong {
      display: block;
      font-size: 22px;
    }
    .stat span {
      font-size: 11px;
      color: var(--ion-color-medium);
    }
    .favourite {
      text-align: center;
      margin: 14px 16px 0;
      color: var(--ion-color-medium);
    }
    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .row ion-button {
      text-transform: none;
      margin: -8px 0;
    }
    .note {
      border-left: 4px solid transparent;
    }
    .note.unread {
      border-left-color: var(--ion-color-primary);
    }
    .note-title {
      font-weight: 700;
      margin-bottom: 2px;
    }
    .time {
      font-size: 12px;
      margin-top: 6px;
    }
    .empty.small {
      padding: 24px;
    }
    .empty.small ion-icon {
      font-size: 32px;
    }
  `,
})
export class ProfilePage implements ViewWillEnter {
  protected readonly auth = inject(AuthService);
  protected readonly api = inject(ApiService);
  private readonly ui = inject(Ui);

  protected readonly stats = signal<Stats | null>(null);
  protected readonly notifications = signal<AppNotification[]>([]);
  protected readonly initials = computed(() =>
    (this.auth.user()?.name ?? '')
      .split(/\s+/)
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase(),
  );

  constructor() {
    addIcons({ logOutOutline, notificationsOutline });
  }

  async ionViewWillEnter() {
    try {
      const [stats, notes] = await Promise.all([this.api.stats(), this.api.notifications()]);
      this.stats.set(stats);
      this.notifications.set(notes.items);
    } catch (err) {
      await this.ui.toast(errorMessage(err), 'danger');
    }
  }

  protected async markAllRead() {
    await this.api.markAllRead();
    this.notifications.update((list) => list.map((n) => ({ ...n, read: true })));
  }
}
