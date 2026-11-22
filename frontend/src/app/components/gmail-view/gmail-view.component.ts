import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { GmailMessageSummary, GmailService } from '../../services/gmail.service';
import { GarageConfig } from '../../models/fleet.models';

@Component({
  selector: 'app-gmail-view',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="space-y-4">
      <!-- Top Header -->
      <div class="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-300/80">
        <div>
          <p class="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            GOOGLE WORKSPACE GMAIL · {{ garageConfig.garageName.toUpperCase() }}
          </p>
          <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-0.5 flex items-center gap-2">
            <lucide-icon name="mail" class="w-5 h-5 text-slate-700"></lucide-icon>
            <span>Garage Gmail Communications</span>
          </h1>
          <p class="text-xs text-slate-500 mt-0.5">
            Read fleet inquiries, reply to customers &amp; parts suppliers, and dispatch service notices directly via Gmail
          </p>
        </div>

        @if (gmail.isConnected()) {
          <div class="flex flex-wrap items-center gap-2">
            <div class="flex items-center gap-2 px-3 py-1.5 rounded-md bg-white border border-slate-300 text-xs">
              <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span class="font-semibold text-slate-800">{{ gmail.userEmail() }}</span>
            </div>

            <button
              type="button"
              (click)="openNewCompose()"
              class="flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-bold bg-slate-800 hover:bg-slate-900 text-white shadow-2xs transition-colors"
            >
              <lucide-icon name="send" class="w-3.5 h-3.5"></lucide-icon>
              <span>Compose Email</span>
            </button>

            <button
              type="button"
              (click)="gmail.disconnect()"
              class="flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 transition-colors"
            >
              <lucide-icon name="log-out" class="w-3.5 h-3.5"></lucide-icon>
              <span>Disconnect</span>
            </button>
          </div>
        }
      </div>

      <!-- Status / Error Banners -->
      @if (gmail.statusMsg(); as status) {
        <div class="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900 text-xs font-semibold flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <lucide-icon name="circle-check" class="w-4 h-4 text-emerald-600 shrink-0"></lucide-icon>
            <span>{{ status }}</span>
          </div>
          <button type="button" (click)="gmail.statusMsg.set(null)" class="text-emerald-700 hover:text-emerald-900">
            <lucide-icon name="x" class="w-3.5 h-3.5"></lucide-icon>
          </button>
        </div>
      }

      @if (gmail.errorMsg(); as err) {
        <div class="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900 text-xs font-semibold flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <lucide-icon name="triangle-alert" class="w-4 h-4 text-rose-600 shrink-0"></lucide-icon>
            <span>{{ err }}</span>
          </div>
          <button type="button" (click)="gmail.errorMsg.set(null)" class="text-rose-700 hover:text-rose-900">
            <lucide-icon name="x" class="w-3.5 h-3.5"></lucide-icon>
          </button>
        </div>
      }

      <!-- Unauthenticated Sign-In View -->
      @if (!gmail.isConnected()) {
        <div class="bg-white rounded-xl border border-slate-300/80 shadow-xs p-8 max-w-2xl mx-auto text-center space-y-5 mt-6">
          <div class="w-14 h-14 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto">
            <lucide-icon name="mail" class="w-7 h-7 text-slate-700"></lucide-icon>
          </div>

          <div class="space-y-1.5">
            <h2 class="text-lg font-bold text-slate-900">
              Connect Your Google Account for Gmail
            </h2>
            <p class="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
              Sign in with Google to view your garage inbox, reply to fleet operators and spare-parts vendors, and email GST tax invoices directly from the dashboard.
            </p>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left text-[11px] bg-slate-50 border border-slate-200 rounded-lg p-3.5">
            <div class="flex items-start gap-2">
              <lucide-icon name="inbox" class="w-4 h-4 text-slate-700 shrink-0 mt-0.5"></lucide-icon>
              <div>
                <p class="font-bold text-slate-800">Read &amp; Search</p>
                <p class="text-slate-500">Browse Inbox &amp; Sent threads</p>
              </div>
            </div>
            <div class="flex items-start gap-2">
              <lucide-icon name="send" class="w-4 h-4 text-slate-700 shrink-0 mt-0.5"></lucide-icon>
              <div>
                <p class="font-bold text-slate-800">Dispatch Invoices</p>
                <p class="text-slate-500">Send POs &amp; service updates</p>
              </div>
            </div>
            <div class="flex items-start gap-2">
              <lucide-icon name="shield-check" class="w-4 h-4 text-emerald-700 shrink-0 mt-0.5"></lucide-icon>
              <div>
                <p class="font-bold text-slate-800">Confirm Before Send</p>
                <p class="text-slate-500">Review every email action</p>
              </div>
            </div>
          </div>

          <div class="flex justify-center pt-1">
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
                  {{ gmail.isSigningIn() ? 'Connecting to Google...' : 'Sign in with Google' }}
                </span>
                <span style="display: none;">Sign in with Google</span>
              </div>
            </button>
          </div>

          <p class="text-[11px] text-slate-400">
            Session access tokens are kept strictly in memory and cleared when you disconnect or close this tab.
          </p>
        </div>
      } @else {
        <!-- Authenticated Mailbox Controls -->
        <div class="bg-white rounded-xl border border-slate-300/80 p-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              (click)="switchLabel('INBOX')"
              [class]="labelBtnClass('INBOX')"
            >
              <lucide-icon name="inbox" class="w-3.5 h-3.5"></lucide-icon>
              <span>Inbox</span>
            </button>
            <button
              type="button"
              (click)="switchLabel('SENT')"
              [class]="labelBtnClass('SENT')"
            >
              <lucide-icon name="send" class="w-3.5 h-3.5"></lucide-icon>
              <span>Sent</span>
            </button>
            <button
              type="button"
              (click)="switchLabel('ALL')"
              [class]="labelBtnClass('ALL')"
            >
              <lucide-icon name="mail" class="w-3.5 h-3.5"></lucide-icon>
              <span>All Mail</span>
            </button>
          </div>

          <form (ngSubmit)="refreshMessages()" class="flex items-center gap-2 flex-1 max-w-md">
            <div class="relative flex-1">
              <lucide-icon
                name="search"
                class="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              ></lucide-icon>
              <input
                type="text"
                name="gmailSearch"
                [(ngModel)]="searchQuery"
                placeholder="Search Gmail by sender, subject, or plate..."
                class="w-full bg-slate-50 border border-slate-300 rounded-md py-1.5 pl-8 pr-3 text-xs focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-slate-500"
              />
            </div>
            <button
              type="submit"
              class="px-3 py-1.5 rounded-md text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300"
            >
              Search
            </button>
            <button
              type="button"
              (click)="refreshMessages()"
              [disabled]="gmail.isLoadingMessages()"
              class="p-1.5 rounded-md bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 disabled:opacity-50"
              title="Refresh Mailbox"
            >
              <lucide-icon name="refresh-cw" class="w-3.5 h-3.5"></lucide-icon>
            </button>
          </form>
        </div>

        <!-- Split Mailbox View -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <!-- Left Message List -->
          <div class="lg:col-span-5 bg-white rounded-xl border border-slate-300/80 overflow-hidden shadow-2xs flex flex-col max-h-[600px]">
            <div class="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-600">
              <span>{{ activeLabel }} Messages ({{ gmail.messages().length }})</span>
              @if (gmail.isLoadingMessages()) {
                <span class="text-slate-500 lowercase font-normal">syncing...</span>
              }
            </div>

            <div class="overflow-y-auto divide-y divide-slate-100 flex-1">
              @if (gmail.messages().length === 0 && !gmail.isLoadingMessages()) {
                <div class="p-8 text-center text-xs text-slate-400">
                  No messages matched this folder or search filter.
                </div>
              } @else {
                @for (msg of gmail.messages(); track msg.id) {
                  <button
                    type="button"
                    (click)="gmail.selectedMessage.set(msg)"
                    [class]="
                      'w-full p-3.5 text-left transition-colors ' +
                      (gmail.selectedMessage()?.id === msg.id
                        ? 'bg-slate-100 border-l-4 border-l-slate-800'
                        : 'hover:bg-slate-50')
                    "
                  >
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex items-center gap-2 min-w-0">
                        @if (msg.isUnread) {
                          <span class="w-2 h-2 rounded-full bg-blue-600 shrink-0"></span>
                        }
                        <span
                          [class]="
                            'text-xs truncate ' +
                            (msg.isUnread ? 'font-bold text-slate-900' : 'font-semibold text-slate-700')
                          "
                        >
                          {{ extractSenderName(msg.from) }}
                        </span>
                      </div>
                      <span class="text-[10px] font-mono text-slate-400 shrink-0">
                        {{ formatShortDate(msg.date) }}
                      </span>
                    </div>
                    <p
                      [class]="
                        'text-xs truncate mt-1 ' +
                        (msg.isUnread ? 'font-bold text-slate-900' : 'font-medium text-slate-800')
                      "
                    >
                      {{ msg.subject }}
                    </p>
                    <p class="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                      {{ msg.snippet }}
                    </p>
                  </button>
                }
              }
            </div>
          </div>

          <!-- Right Message Detail -->
          <div class="lg:col-span-7 bg-white rounded-xl border border-slate-300/80 shadow-2xs min-h-[420px] flex flex-col">
            @if (gmail.selectedMessage(); as msg) {
              <div class="p-5 border-b border-slate-200 bg-slate-50/70 space-y-3">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <h2 class="text-base font-bold text-slate-900 leading-snug">
                    {{ msg.subject }}
                  </h2>

                  <div class="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      (click)="replyToMessage(msg)"
                      class="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold bg-slate-800 hover:bg-slate-900 text-white transition-colors"
                    >
                      <lucide-icon name="reply" class="w-3.5 h-3.5"></lucide-icon>
                      <span>Reply</span>
                    </button>
                    <button
                      type="button"
                      (click)="requestTrashConfirmation(msg)"
                      class="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors"
                    >
                      <lucide-icon name="trash-2" class="w-3.5 h-3.5"></lucide-icon>
                      <span>Move to Trash</span>
                    </button>
                  </div>
                </div>

                <div class="text-xs text-slate-600 space-y-1">
                  <div>
                    <span class="font-semibold text-slate-500">From:</span>
                    <span class="ml-1 font-medium text-slate-900">{{ msg.from }}</span>
                  </div>
                  @if (msg.to) {
                    <div>
                      <span class="font-semibold text-slate-500">To:</span>
                      <span class="ml-1 text-slate-700">{{ msg.to }}</span>
                    </div>
                  }
                  <div>
                    <span class="font-semibold text-slate-500">Date:</span>
                    <span class="ml-1 font-mono text-[11px] text-slate-600">{{ msg.date }}</span>
                  </div>
                </div>
              </div>

              <div class="p-5 flex-1 overflow-y-auto">
                <pre class="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-800 leading-relaxed">{{ msg.bodyText || msg.snippet }}</pre>
              </div>
            } @else {
              <div class="flex-1 flex flex-col items-center justify-center p-10 text-center text-slate-400">
                <lucide-icon name="mail" class="w-10 h-10 mb-2 text-slate-300"></lucide-icon>
                <p class="text-sm font-semibold text-slate-600">Select an email to read</p>
                <p class="text-xs text-slate-400 mt-1">
                  Or click Compose Email to send a fleet dispatch notice or invoice update.
                </p>
              </div>
            }
          </div>
        </div>
      }

      <!-- Explicit Trash Confirmation Modal (MANDATORY before mutating Gmail data) -->
      @if (pendingTrashMessage; as target) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div class="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden text-xs">
            <div class="bg-slate-800 text-white px-5 py-3.5 flex items-center justify-between">
              <div class="flex items-center gap-2">
                <lucide-icon name="trash-2" class="w-4 h-4 text-rose-400"></lucide-icon>
                <h3 class="text-sm font-bold">Confirm Move to Gmail Trash</h3>
              </div>
              <button
                type="button"
                (click)="pendingTrashMessage = null"
                class="text-slate-400 hover:text-white"
              >
                <lucide-icon name="x" class="w-5 h-5"></lucide-icon>
              </button>
            </div>

            <div class="p-5 space-y-3">
              <p class="text-slate-700 leading-relaxed">
                Are you sure you want to move this email to your Gmail Trash?
              </p>
              <div class="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                <p class="font-bold text-slate-900">{{ target.subject }}</p>
                <p class="text-slate-600">From: {{ target.from }}</p>
              </div>
            </div>

            <div class="p-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                (click)="pendingTrashMessage = null"
                class="px-4 py-2 rounded border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                [disabled]="isTrashing"
                (click)="confirmTrashMessage()"
                class="px-4 py-2 rounded bg-rose-700 hover:bg-rose-800 text-white font-bold disabled:opacity-50"
              >
                {{ isTrashing ? 'Moving...' : 'Confirm Move to Trash' }}
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class GmailViewComponent {
  readonly gmail = inject(GmailService);

  @Input() garageConfig!: GarageConfig;

  activeLabel: 'INBOX' | 'SENT' | 'ALL' = 'INBOX';
  searchQuery = '';
  pendingTrashMessage: GmailMessageSummary | null = null;
  isTrashing = false;

  labelBtnClass(label: 'INBOX' | 'SENT' | 'ALL'): string {
    return (
      'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors ' +
      (this.activeLabel === label
        ? 'bg-slate-800 text-white'
        : 'bg-slate-100 text-slate-700 hover:bg-slate-200')
    );
  }

  switchLabel(label: 'INBOX' | 'SENT' | 'ALL'): void {
    this.activeLabel = label;
    void this.gmail.loadMessages(this.activeLabel, this.searchQuery);
  }

  refreshMessages(): void {
    void this.gmail.loadMessages(this.activeLabel, this.searchQuery);
  }

  openNewCompose(): void {
    this.gmail.openComposeWithDraft({
      to: '',
      subject: '',
      body: `Hello,\n\nRegards,\n${this.garageConfig.garageName}\n${this.garageConfig.phone}`,
      contextLabel: 'New Message',
    });
  }

  replyToMessage(msg: GmailMessageSummary): void {
    const emailMatch = msg.from.match(/<([^>]+)>/);
    const replyAddr = emailMatch ? emailMatch[1] : msg.from;
    const subj = msg.subject.toLowerCase().startsWith('re:') ? msg.subject : `Re: ${msg.subject}`;
    this.gmail.openComposeWithDraft({
      to: replyAddr,
      subject: subj,
      contextLabel: `Reply to ${this.extractSenderName(msg.from)}`,
      body: `\n\n---\nOn ${msg.date}, ${msg.from} wrote:\n${msg.bodyText || msg.snippet}`,
    });
  }

  requestTrashConfirmation(msg: GmailMessageSummary): void {
    this.pendingTrashMessage = msg;
  }

  async confirmTrashMessage(): Promise<void> {
    if (!this.pendingTrashMessage || this.isTrashing) return;
    this.isTrashing = true;
    await this.gmail.trashMessageConfirmed(this.pendingTrashMessage.id);
    this.isTrashing = false;
    this.pendingTrashMessage = null;
  }

  extractSenderName(fromHeader: string): string {
    const idx = fromHeader.indexOf('<');
    if (idx > 0) {
      return fromHeader.slice(0, idx).replace(/"/g, '').trim();
    }
    return fromHeader;
  }

  formatShortDate(rawDate: string): string {
    if (!rawDate) return '';
    const d = new Date(rawDate);
    if (Number.isNaN(d.getTime())) return rawDate.slice(0, 12);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
}
