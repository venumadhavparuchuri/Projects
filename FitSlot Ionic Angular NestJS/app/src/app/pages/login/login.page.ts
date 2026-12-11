import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonButton,
  IonContent,
  IonInput,
  IonSegment,
  IonSegmentButton,
  IonLabel,
  IonSpinner,
  IonNote,
} from '@ionic/angular';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/http';

@Component({
  selector: 'app-login',
  imports: [
    FormsModule,
    IonContent,
    IonInput,
    IonButton,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonSpinner,
    IonNote,
  ],
  template: `
    <ion-content class="ion-padding">
      <div class="wrap">
        <div class="brand">
          <div class="logo" aria-hidden="true"><span></span><span></span><span></span></div>
          <h1>FitSlot</h1>
          <p class="muted">
            Book gym classes in seconds. Full? Join the waitlist and we'll move you in
            automatically.
          </p>
        </div>

        <ion-segment
          [value]="mode()"
          (ionChange)="mode.set($any($event.detail.value)); error.set('')"
        >
          <ion-segment-button value="login"><ion-label>Sign in</ion-label></ion-segment-button>
          <ion-segment-button value="register"
            ><ion-label>Create account</ion-label></ion-segment-button
          >
        </ion-segment>

        <form (ngSubmit)="submit()" #form="ngForm">
          @if (mode() === 'register') {
            <ion-input
              label="Name"
              labelPlacement="floating"
              fill="outline"
              name="name"
              [(ngModel)]="name"
              required
              autocomplete="name"
            />
          }
          <ion-input
            label="Email"
            labelPlacement="floating"
            fill="outline"
            type="email"
            name="email"
            [(ngModel)]="email"
            required
            autocomplete="email"
            inputmode="email"
          />
          <ion-input
            label="Password"
            labelPlacement="floating"
            fill="outline"
            type="password"
            name="password"
            [(ngModel)]="password"
            required
            [minlength]="mode() === 'register' ? 8 : 1"
            [helperText]="mode() === 'register' ? 'At least 8 characters' : ''"
          />
          @if (error()) {
            <ion-note color="danger" class="error" role="alert">{{ error() }}</ion-note>
          }
          <ion-button expand="block" type="submit" [disabled]="form.invalid || busy()">
            @if (busy()) {
              <ion-spinner name="crescent" />
            } @else {
              {{ mode() === 'login' ? 'Sign in' : 'Create account' }}
            }
          </ion-button>
        </form>

        @if (mode() === 'login') {
          <div class="demo">
            <p class="muted">Try the demo</p>
            <ion-button
              fill="outline"
              size="small"
              (click)="demo('demo@fitslot.dev', 'demo12345')"
              [disabled]="busy()"
              >Member account</ion-button
            >
            <ion-button
              fill="outline"
              size="small"
              (click)="demo('coach@fitslot.dev', 'coach12345')"
              [disabled]="busy()"
              >Staff account</ion-button
            >
          </div>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .wrap {
      max-width: 420px;
      margin: 0 auto;
      padding-top: max(6vh, 24px);
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .brand {
      text-align: center;
    }
    .brand h1 {
      font-size: 32px;
      font-weight: 800;
      margin: 14px 0 6px;
    }
    .brand p {
      margin: 0;
      line-height: 1.5;
    }
    .logo {
      width: 64px;
      height: 64px;
      margin: 0 auto;
      border-radius: 18px;
      background: var(--ion-color-primary);
      display: flex;
      align-items: flex-end;
      justify-content: center;
      gap: 6px;
      padding-bottom: 16px;
    }
    .logo span {
      width: 8px;
      border-radius: 4px;
      background: #fff;
    }
    .logo span:nth-child(1) {
      height: 18px;
    }
    .logo span:nth-child(2) {
      height: 30px;
    }
    .logo span:nth-child(3) {
      height: 24px;
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .error {
      font-size: 14px;
    }
    .demo {
      text-align: center;
    }
    .demo p {
      margin: 0 0 8px;
      font-size: 13px;
    }
  `,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly mode = signal<'login' | 'register'>('login');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected name = '';
  protected email = '';
  protected password = '';

  protected demo(email: string, password: string) {
    this.email = email;
    this.password = password;
    void this.submit();
  }

  protected async submit() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const user =
        this.mode() === 'login'
          ? await this.auth.login(this.email, this.password)
          : await this.auth.register(this.name, this.email, this.password);
      this.password = '';
      await this.router.navigateByUrl(user.role === 'admin' ? '/tabs/admin' : '/tabs/schedule', {
        replaceUrl: true,
      });
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
