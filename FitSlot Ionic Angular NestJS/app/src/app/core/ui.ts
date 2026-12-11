import { inject, Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Haptics, NotificationType } from '@capacitor/haptics';
import { AlertController, ToastController } from '@ionic/angular';

/** Small helpers for toasts, confirmations and haptic feedback. */
@Injectable({ providedIn: 'root' })
export class Ui {
  private readonly toasts = inject(ToastController);
  private readonly alerts = inject(AlertController);

  async toast(message: string, color: 'success' | 'danger' | 'medium' = 'medium') {
    const t = await this.toasts.create({ message, duration: 2500, color, position: 'top' });
    await t.present();
  }

  async confirm(
    header: string,
    message: string,
    confirmText: string,
    destructive = false,
  ): Promise<boolean> {
    const alert = await this.alerts.create({
      header,
      message,
      buttons: [
        { text: 'Keep', role: 'cancel' },
        { text: confirmText, role: 'confirm', cssClass: destructive ? 'alert-danger' : undefined },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    return role === 'confirm';
  }

  async success() {
    if (Capacitor.isNativePlatform())
      await Haptics.notification({ type: NotificationType.Success });
  }
}

/** "Today", "Tomorrow" or e.g. "Mon 14 Dec". */
export function dayLabel(date: Date, now = new Date()): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((d.getTime() - today.getTime()) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
