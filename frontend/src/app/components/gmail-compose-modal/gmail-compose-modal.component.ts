import { Component, Input, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { GmailService } from '../../services/gmail.service';
import { GarageConfig } from '../../models/fleet.models';

@Component({
  selector: 'app-gmail-compose-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    @if (gmail.isComposeOpen()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
        <div class="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-2xl w-full overflow-hidden flex flex-col max-h-[92vh]">
          <!-- Modal Header -->
          <div class="bg-slate-800 text-white px-5 py-3.5 flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <lucide-icon name="mail" class="w-4 h-4 text-slate-300"></lucide-icon>
              <div>
                <h3 class="text-sm font-bold tracking-wide">
                  {{ confirmingSend ? 'Confirm Email Dispatch via Gmail' : 'Compose Garage Email (Gmail)' }}
                </h3>
                @if (contextLabel) {
                  <p class="text-[10px] text-slate-300 font-mono">{{ contextLabel }}</p>
                }
              </div>
            </div>
            <button
              type="button"
              (click)="close()"
              class="text-slate-400 hover:text-white p-1"
              aria-label="Close compose modal"
            >
              <lucide-icon name="x" class="w-5 h-5"></lucide-icon>
            </button>
          </div>

          <div class="overflow-y-auto flex-1 p-5 space-y-4 text-xs">
            @if (localError) {
              <div class="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900 font-semibold flex items-center gap-2">
                <lucide-icon name="triangle-alert" class="w-4 h-4 text-rose-600 shrink-0"></lucide-icon>
                <span>{{ localError }}</span>
              </div>
            }

            <!-- Connect Google Prompt if not authenticated yet -->
            @if (!gmail.isConnected()) {
              <div class="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-4">
                <div class="space-y-0.5 max-w-sm">
                  <p class="font-bold text-slate-900">Sign in with Google to Send</p>
                  <p class="text-[11px] text-slate-600">
                    Your pre-filled message below is preserved. Connect your Gmail account first to send it.
                  </p>
                </div>
                <button
                  type="button"
                  (click)="gmail.signInWithGoogle()"
                  [disabled]="gmail.isSigningIn()"
                  class="gsi-material-button"
                >
                  <div class="gsi-material-button-state"></div>
                  <div class="gsi-material-button-content-wrapper">
                    <div class="gsi-material-button-icon">
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        style="display: block;"
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        ></path>
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        ></path>
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        ></path>
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        ></path>
                        <path fill="none" d="M0 0h48v48H0z"></path>
                      </svg>
                    </div>
                    <span class="gsi-material-button-contents">
                      {{ gmail.isSigningIn() ? 'Signing in...' : 'Sign in with Google' }}
                    </span>
                    <span style="display: none;">Sign in with Google</span>
                  </div>
                </button>
              </div>
            }

            @if (!confirmingSend) {
              <!-- Quick Templates -->
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-[10px] font-bold uppercase tracking-wider text-slate-500 mr-1">
                  Quick Templates:
                </span>
                <button
                  type="button"
                  (click)="applyTemplate('service_reminder')"
                  class="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold border border-slate-200"
                >
                  Service Reminder
                </button>
                <button
                  type="button"
                  (click)="applyTemplate('repair_approval')"
                  class="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold border border-slate-200"
                >
                  Repair Approval
                </button>
                <button
                  type="button"
                  (click)="applyTemplate('parts_reorder')"
                  class="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold border border-slate-200"
                >
                  Parts Reorder
                </button>
              </div>

              <!-- Compose Fields -->
              <div class="space-y-3">
                <div>
                  <label class="block font-bold text-slate-700 mb-1">To (Recipient Email) *</label>
                  <input
                    type="email"
                    [(ngModel)]="to"
                    placeholder="fleet-owner@company.com"
                    class="w-full p-2.5 border border-slate-300 rounded-md bg-white focus:outline-hidden focus:ring-1 focus:ring-slate-500"
                  />
                </div>

                <div>
                  <label class="block font-bold text-slate-700 mb-1">Subject *</label>
                  <input
                    type="text"
                    [(ngModel)]="subject"
                    placeholder="Service update / Invoice / Purchase Order..."
                    class="w-full p-2.5 border border-slate-300 rounded-md bg-white font-semibold focus:outline-hidden focus:ring-1 focus:ring-slate-500"
                  />
                </div>

                <div>
                  <label class="block font-bold text-slate-700 mb-1">Message Body</label>
                  <textarea
                    rows="9"
                    [(ngModel)]="body"
                    class="w-full p-2.5 border border-slate-300 rounded-md bg-white leading-relaxed focus:outline-hidden focus:ring-1 focus:ring-slate-500"
                  ></textarea>
                </div>
              </div>
            } @else {
              <!-- MANDATORY EXPLICIT SEND CONFIRMATION STEP -->
              <div class="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-3">
                <div class="flex items-start gap-2.5">
                  <lucide-icon name="shield-check" class="w-5 h-5 text-amber-700 shrink-0 mt-0.5"></lucide-icon>
                  <div>
                    <h4 class="text-sm font-bold text-slate-900">
                      Review &amp; Confirm Before Sending
                    </h4>
                    <p class="text-[11px] text-slate-700 mt-0.5">
                      Please verify the recipient, subject, and message below. Clicking Confirm will send this email from
                      <span class="font-bold">{{ gmail.userEmail() }}</span>.
                    </p>
                  </div>
                </div>

                <div class="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2">
                  <div class="flex items-center gap-2 text-xs">
                    <span class="font-bold text-slate-500 w-16 shrink-0">From:</span>
                    <span class="font-mono text-slate-800">{{ gmail.userEmail() }}</span>
                  </div>
                  <div class="flex items-center gap-2 text-xs">
                    <span class="font-bold text-slate-500 w-16 shrink-0">To:</span>
                    <span class="font-mono font-bold text-slate-900">{{ to }}</span>
                  </div>
                  <div class="flex items-center gap-2 text-xs">
                    <span class="font-bold text-slate-500 w-16 shrink-0">Subject:</span>
                    <span class="font-bold text-slate-900">{{ subject || '(No Subject)' }}</span>
                  </div>
                  <div class="pt-2 border-t border-slate-100">
                    <span class="text-[10px] font-bold uppercase text-slate-400 block mb-1">Message Preview</span>
                    <pre class="whitespace-pre-wrap font-sans text-xs text-slate-700 max-h-52 overflow-y-auto">{{ body }}</pre>
                  </div>
                </div>
              </div>
            }
          </div>

          <!-- Footer -->
          <div class="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
            <span class="text-[11px] text-slate-500">
              @if (gmail.isConnected()) {
                Sending via {{ gmail.userEmail() }}
              } @else {
                Google sign-in required to send
              }
            </span>

            <div class="flex items-center gap-2">
              @if (!confirmingSend) {
                <button
                  type="button"
                  (click)="close()"
                  class="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  [disabled]="!gmail.isConnected()"
                  (click)="proceedToConfirm()"
                  class="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-slate-800 hover:bg-slate-900 rounded-md disabled:opacity-50"
                >
                  <lucide-icon name="send" class="w-3.5 h-3.5"></lucide-icon>
                  <span>Review &amp; Send</span>
                </button>
              } @else {
                <button
                  type="button"
                  (click)="confirmingSend = false"
                  class="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
                >
                  Back to Edit
                </button>
                <button
                  type="button"
                  [disabled]="gmail.isSending()"
                  (click)="confirmSendNow()"
                  class="flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md disabled:opacity-50"
                >
                  <lucide-icon name="circle-check" class="w-4 h-4"></lucide-icon>
                  <span>{{ gmail.isSending() ? 'Sending...' : 'Confirm & Send via Gmail' }}</span>
                </button>
              }
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class GmailComposeModalComponent {
  readonly gmail = inject(GmailService);

  @Input() garageConfig?: GarageConfig;

  to = '';
  subject = '';
  body = '';
  contextLabel = '';
  confirmingSend = false;
  localError: string | null = null;

  constructor() {
    effect(() => {
      const open = this.gmail.isComposeOpen();
      const draft = this.gmail.composeDraft();
      if (open) {
        this.to = draft.to;
        this.subject = draft.subject;
        this.body = draft.body;
        this.contextLabel = draft.contextLabel || '';
        this.confirmingSend = false;
        this.localError = null;
      }
    });
  }

  applyTemplate(type: 'service_reminder' | 'repair_approval' | 'parts_reorder'): void {
    const garage = this.garageConfig?.garageName || 'Pitstop Garage';
    const phone = this.garageConfig?.phone || '';
    if (type === 'service_reminder') {
      this.subject = `Preventive Service Reminder — ${garage}`;
      this.body = `Hello,\n\nThis is a reminder from ${garage} that your commercial truck is due for scheduled preventive maintenance.\n\nPlease reply with your preferred bay slot so we can reserve spare parts and assign our lead mechanic.\n\nBest regards,\n${garage}\n${phone}`;
    } else if (type === 'repair_approval') {
      this.subject = `Repair & Spare Parts Approval Request — ${garage}`;
      this.body = `Hello,\n\nDuring workshop inspection at ${garage}, our diagnostic technician identified additional repair work required before road dispatch.\n\nPlease confirm approval so our team can proceed with spare parts installation and final billing.\n\nBest regards,\n${garage}\n${phone}`;
    } else {
      this.subject = `Spare Parts Purchase Reorder Request — ${garage}`;
      this.body = `Hello,\n\nWe would like to place an urgent spare-parts replenishment order for ${garage}.\n\nPlease confirm stock availability, unit pricing, and expected delivery timeline.\n\nBest regards,\n${garage}\n${phone}`;
    }
  }

  proceedToConfirm(): void {
    this.localError = null;
    if (!this.to.trim()) {
      this.localError = 'Please enter a valid recipient email address.';
      return;
    }
    if (!this.subject.trim()) {
      this.localError = 'Please enter an email subject.';
      return;
    }
    this.confirmingSend = true;
  }

  async confirmSendNow(): Promise<void> {
    this.localError = null;
    const res = await this.gmail.sendEmailConfirmed({
      to: this.to,
      subject: this.subject,
      body: this.body,
    });
    if (!res.success && res.error) {
      this.localError = res.error;
      this.confirmingSend = false;
    }
  }

  close(): void {
    this.confirmingSend = false;
    this.localError = null;
    this.gmail.closeCompose();
  }
}
