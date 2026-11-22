import { Component, EventEmitter, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { AuthSessionService } from '../../services/auth-session.service';

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="min-h-screen bg-[#f4f6f9] text-slate-900 grid grid-cols-1 lg:grid-cols-12">
      <!-- Left Architectural Workshop Showcase -->
      <div class="lg:col-span-7 relative bg-slate-900 text-white flex flex-col justify-between min-h-[340px] lg:min-h-screen overflow-hidden">
        @if (!heroImageError) {
          <img
            src="/assets/images/login_garage_hero_1795362741461.jpg"
            alt="Commercial truck inside a modern steel and concrete maintenance workshop bay"
            referrerPolicy="no-referrer"
            (error)="heroImageError = true"
            class="absolute inset-0 w-full h-full object-cover"
          />
        }
        <div
          class="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/55 to-slate-950/40"
          aria-hidden="true"
        ></div>

        <div class="relative z-10 p-6 sm:p-10 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-lg bg-white/10 backdrop-blur-xs border border-white/20 flex items-center justify-center">
              <lucide-icon name="truck" class="w-5 h-5 text-white"></lucide-icon>
            </div>
            <span class="text-sm font-bold tracking-tight text-white">
              Pitstop Fleet Operations
            </span>
          </div>
          <span class="text-xs font-medium text-slate-300">
            Bengaluru Commercial Hub
          </span>
        </div>

        <div class="relative z-10 p-6 sm:p-10 lg:p-12 max-w-2xl space-y-6">
          <div class="space-y-3">
            <p class="text-xs font-semibold tracking-wide text-slate-300">
              Commercial Fleet &amp; Workshop Management
            </p>
            <h1
              class="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.12]"
              style="text-wrap: balance;"
            >
              Keep every commercial truck service-ready and accounted for.
            </h1>
            <p class="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              Coordinate workshop bay slots, spare-parts consumption, live corridor telemetry, GST invoicing, and fleet analytics from one unified operations portal.
            </p>
          </div>

          <div class="grid grid-cols-3 gap-6 pt-5 border-t border-white/15 text-xs">
            <div>
              <div class="font-mono text-xl sm:text-2xl font-bold text-white tabular-nums">6</div>
              <div class="text-slate-300 mt-0.5">Truck Categories</div>
            </div>
            <div>
              <div class="font-mono text-xl sm:text-2xl font-bold text-white tabular-nums">4-Stage</div>
              <div class="text-slate-300 mt-0.5">Workshop Dispatch</div>
            </div>
            <div>
              <div class="font-mono text-xl sm:text-2xl font-bold text-white tabular-nums">Live</div>
              <div class="text-slate-300 mt-0.5">Charts &amp; Telemetry</div>
            </div>
          </div>
        </div>
      </div>

      <!-- Right Admin Login Panel -->
      <div class="lg:col-span-5 flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-[#f4f6f9]">
        <div class="w-full max-w-md bg-white rounded-xl border border-slate-200 p-7 sm:p-9 space-y-6">
          <div class="space-y-1.5">
            <p class="text-xs font-semibold text-slate-500">
              Operations Portal Access
            </p>
            <h2 class="text-2xl font-bold tracking-tight text-slate-900">
              Sign in to continue
            </h2>
            <p class="text-xs text-slate-500 leading-relaxed">
              Enter the administrator credentials to open the platform home overview, live dispatch board, and graphical fleet analysis.
            </p>
          </div>

          @if (errorMessage) {
            <div
              role="alert"
              class="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 text-xs font-medium flex items-start gap-2.5"
            >
              <lucide-icon name="triangle-alert" class="w-4 h-4 text-rose-600 shrink-0 mt-0.5"></lucide-icon>
              <span>{{ errorMessage }}</span>
            </div>
          }

          <form (ngSubmit)="handleSubmit()" class="space-y-4">
            <div>
              <label for="login-username" class="block text-xs font-semibold text-slate-700 mb-1.5">
                Username
              </label>
              <div class="relative">
                <lucide-icon
                  name="user"
                  class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                ></lucide-icon>
                <input
                  id="login-username"
                  name="username"
                  type="text"
                  autocomplete="username"
                  required
                  [(ngModel)]="username"
                  placeholder="Enter username"
                  class="w-full bg-white border border-slate-300 rounded-lg py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-slate-800 focus:border-slate-800"
                />
              </div>
            </div>

            <div>
              <label for="login-password" class="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <div class="relative">
                <lucide-icon
                  name="lock"
                  class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                ></lucide-icon>
                <input
                  id="login-password"
                  name="password"
                  [type]="showPassword ? 'text' : 'password'"
                  autocomplete="current-password"
                  required
                  [(ngModel)]="password"
                  placeholder="Enter password"
                  class="w-full bg-white border border-slate-300 rounded-lg py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-slate-800 focus:border-slate-800"
                />
                <button
                  type="button"
                  (click)="showPassword = !showPassword"
                  class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                  [attr.aria-label]="showPassword ? 'Hide password' : 'Show password'"
                >
                  <lucide-icon [name]="showPassword ? 'eye-off' : 'eye'" class="w-4 h-4"></lucide-icon>
                </button>
              </div>
            </div>

            <button
              type="submit"
              class="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Sign In</span>
              <lucide-icon name="arrow-right" class="w-4 h-4"></lucide-icon>
            </button>
          </form>

          <!-- Clean Admin Credential Reference -->
          <div class="pt-4 border-t border-slate-200 flex items-center justify-between gap-3 text-xs">
            <div class="text-slate-500">
              Default access:
              <span class="font-mono font-semibold text-slate-800">admin</span>
              <span aria-hidden="true"> / </span>
              <span class="font-mono font-semibold text-slate-800">admin&#64;1234</span>
            </div>
            <button
              type="button"
              (click)="fillCredentials()"
              class="text-xs font-semibold text-sky-700 hover:text-sky-900 underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Fill credentials
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class LoginPageComponent {
  private readonly authSession = inject(AuthSessionService);

  @Output() authenticated = new EventEmitter<void>();

  username = '';
  password = '';
  showPassword = false;
  errorMessage: string | null = null;
  heroImageError = false;

  fillCredentials(): void {
    this.username = 'admin';
    this.password = 'admin@1234';
    this.errorMessage = null;
  }

  handleSubmit(): void {
    this.errorMessage = null;
    const res = this.authSession.login(this.username, this.password);
    if (!res.success) {
      this.errorMessage = res.error || 'Authentication failed.';
      return;
    }
    this.authenticated.emit();
  }
}
