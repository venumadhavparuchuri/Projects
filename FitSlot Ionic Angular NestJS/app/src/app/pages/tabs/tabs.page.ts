import { Component, inject, OnInit } from '@angular/core';
import { IonBadge, IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  calendar,
  calendarOutline,
  clipboard,
  clipboardOutline,
  person,
  personOutline,
  ticket,
  ticketOutline,
} from 'ionicons/icons';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-tabs',
  imports: [IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel, IonBadge],
  template: `
    <ion-tabs>
      <ion-tab-bar slot="bottom">
        <ion-tab-button tab="schedule">
          <ion-icon name="calendar-outline" />
          <ion-label>Schedule</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="bookings">
          <ion-icon name="ticket-outline" />
          <ion-label>My classes</ion-label>
        </ion-tab-button>
        @if (auth.isStaff()) {
          <ion-tab-button tab="admin">
            <ion-icon name="clipboard-outline" />
            <ion-label>Staff</ion-label>
          </ion-tab-button>
        }
        <ion-tab-button tab="profile">
          <ion-icon name="person-outline" />
          <ion-label>Profile</ion-label>
          @if (api.unread() > 0) {
            <ion-badge color="danger">{{ api.unread() }}</ion-badge>
          }
        </ion-tab-button>
      </ion-tab-bar>
    </ion-tabs>
  `,
})
export class TabsPage implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly api = inject(ApiService);

  constructor() {
    addIcons({
      calendar,
      calendarOutline,
      ticket,
      ticketOutline,
      person,
      personOutline,
      clipboard,
      clipboardOutline,
    });
  }

  ngOnInit() {
    // Load the unread count for the badge; failures here shouldn't block the app.
    this.api.notifications().catch(() => undefined);
  }
}
