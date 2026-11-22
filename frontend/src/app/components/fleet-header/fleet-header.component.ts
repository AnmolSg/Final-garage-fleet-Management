import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LucideAngularModule } from 'lucide-angular';
import { ActiveNavTab } from '../../models/fleet.models';
import { AuthSessionService } from '../../services/auth-session.service';

@Component({
  selector: 'app-fleet-header',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    <header class="no-print bg-white text-slate-900 px-5 lg:px-7 h-14 flex items-center justify-between gap-8 border-b border-slate-200 sticky top-0 z-30 select-none">
      <!-- Zone 1: Single-line Brand Wordmark -->
      <a
        href="#"
        (click)="$event.preventDefault(); selectTab.emit('home')"
        class="text-sm font-bold tracking-tight text-slate-900 hover:text-sky-700 transition-colors whitespace-nowrap shrink-0"
      >
        Pitstop Fleet
      </a>

      <!-- Zone 2: Clean Single-Line Navigation Links -->
      <nav class="flex items-center gap-5 lg:gap-6 text-xs font-medium overflow-x-auto">
        @for (item of navItems; track item.id) {
          <button
            type="button"
            (click)="selectTab.emit(item.id)"
            [class]="
              'h-14 flex items-center transition-colors border-b-2 whitespace-nowrap shrink-0 cursor-pointer ' +
              (activeTab === item.id
                ? 'text-slate-900 font-semibold border-slate-900'
                : 'text-slate-500 hover:text-slate-900 border-transparent')
            "
          >
            {{ item.label }}
          </button>
        }
      </nav>

      <!-- Zone 3: Primary Action & Session Controls -->
      <div class="flex items-center gap-3 shrink-0">
        <button
          type="button"
          (click)="openBookingWizard.emit()"
          class="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Book Service
        </button>

        <button
          type="button"
          (click)="signOut()"
          class="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
          title="Sign out to Login Page"
          aria-label="Sign out"
        >
          <lucide-icon name="log-out" class="w-4 h-4"></lucide-icon>
        </button>
      </div>
    </header>
  `,
})
export class FleetHeaderComponent {
  private readonly authSession = inject(AuthSessionService);

  @Input({ required: true }) activeTab!: ActiveNavTab;
  @Input() unreadAlertsCount = 0;
  @Input() garageName = '';
  @Output() selectTab = new EventEmitter<ActiveNavTab>();
  @Output() openBookingWizard = new EventEmitter<void>();

  readonly navItems: { id: ActiveNavTab; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'overview', label: 'Overview' },
    { id: 'analysis', label: 'Analysis' },
    { id: 'fleet_map', label: 'Fleet Map' },
    { id: 'calendar', label: 'Calendar' },
    { id: 'inventory', label: 'Inventory' },
    { id: 'invoices', label: 'Invoices' },
    { id: 'vehicles', label: 'Vehicles' },
    { id: 'gmail', label: 'Gmail' },
  ];

  signOut(): void {
    this.authSession.logout();
  }
}
