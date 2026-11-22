import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LucideAngularModule } from 'lucide-angular';
import {
  ActiveNavTab,
  GarageConfig,
  InventoryItem,
  Invoice,
  ServiceBooking,
  VEHICLE_CATEGORY_META,
  Vehicle,
  VehicleCategory,
} from '../../models/fleet.models';

@Component({
  selector: 'app-home-overview',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    <div class="space-y-8 max-w-[1440px] mx-auto">
      <!-- Hero Introduction Split (Equal Height Columns) -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div class="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-7 sm:p-9 flex flex-col justify-between gap-6">
          <div class="space-y-4">
            <div class="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span>{{ garageConfig.garageName }}</span>
              <span aria-hidden="true">·</span>
              <span>Operations Home</span>
            </div>

            <h1
              class="text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight text-slate-900 leading-[1.12]"
              style="text-wrap: balance;"
            >
              Unified truck maintenance, parts control, and fleet analysis.
            </h1>

            <p class="text-[15px] text-slate-600 leading-relaxed max-w-xl">
              This platform connects commercial vehicle diagnostics, a 4-stage service bay pipeline, spare-parts inventory ledgers, GST tax invoicing, simulated GPS corridor tracking, and Gmail customer dispatch in one workspace.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              (click)="navigateTab.emit('overview')"
              class="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <span>Open Dispatch Overview</span>
              <lucide-icon name="arrow-right" class="w-4 h-4"></lucide-icon>
            </button>

            <button
              type="button"
              (click)="navigateTab.emit('analysis')"
              class="px-5 py-2.5 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <lucide-icon name="chart-column" class="w-4 h-4 text-sky-700"></lucide-icon>
              <span>Open Fleet Analysis</span>
            </button>
          </div>
        </div>

        <div class="lg:col-span-6 rounded-xl border border-slate-200 overflow-hidden bg-slate-900 relative min-h-[280px]">
          @if (!corridorImageError) {
            <img
              src="/assets/images/home_fleet_corridor_1795362741551.jpg"
              alt="Commercial trucks staged across a modern logistics hub"
              referrerPolicy="no-referrer"
              (error)="corridorImageError = true"
              class="w-full h-full lg:h-full object-cover"
            />
          }
          <div
            class="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent"
            aria-hidden="true"
          ></div>
          <div class="absolute bottom-0 inset-x-0 p-6 text-white flex flex-wrap items-end justify-between gap-4">
            <div>
              <p class="text-xs font-medium text-slate-300">Live Fleet Readiness</p>
              <p class="text-lg font-bold tracking-tight mt-0.5">
                {{ onRouteCount }} units on route · {{ inBayCount }} in workshop bay
              </p>
            </div>
            <button
              type="button"
              (click)="navigateTab.emit('fleet_map')"
              class="px-4 py-2 rounded-lg bg-white/95 hover:bg-white text-slate-900 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              View Live Fleet Map
            </button>
          </div>
        </div>
      </section>

      <!-- Full-Width Live Insights Strip -->
      <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-white rounded-xl border border-slate-200 p-5">
          <p class="text-xs font-medium text-slate-500">Registered Commercial Trucks</p>
          <p class="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
            {{ vehicles.length }}
          </p>
          <p class="text-xs text-slate-500 mt-2">
            {{ totalFleetKm.toLocaleString('en-IN') }} total logged km
          </p>
        </div>

        <div class="bg-white rounded-xl border border-slate-200 p-5">
          <p class="text-xs font-medium text-slate-500">Active Workshop Pipeline</p>
          <p class="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
            {{ bookings.length }} Jobs
          </p>
          <p class="text-xs text-slate-500 mt-2">
            {{ inProgressJobs }} in bay · {{ preliminaryJobs }} pending approval
          </p>
        </div>

        <div class="bg-white rounded-xl border border-slate-200 p-5">
          <p class="text-xs font-medium text-slate-500">Spare Parts Stock Value</p>
          <p class="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
            {{ garageConfig.currencySymbol }}{{ totalInventoryValue.toLocaleString('en-IN') }}
          </p>
          <p class="text-xs text-amber-700 font-medium mt-2">
            {{ alertStockCount }} SKU(s) below minimum threshold
          </p>
        </div>

        <div class="bg-white rounded-xl border border-slate-200 p-5">
          <p class="text-xs font-medium text-slate-500">Billed Tax Invoice Revenue</p>
          <p class="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
            {{ garageConfig.currencySymbol }}{{ activeInvoiceRevenue.toLocaleString('en-IN') }}
          </p>
          <p class="text-xs text-emerald-700 font-medium mt-2">
            {{ activeInvoicesCount }} active invoice(s) issued
          </p>
        </div>
      </section>

      <!-- Platform Insights & Workflow Architecture -->
      <section class="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-6">
        <div class="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200">
          <div class="space-y-1 max-w-2xl">
            <h2 class="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              How the platform organizes garage and fleet operations
            </h2>
            <p class="text-xs sm:text-sm text-slate-500">
              Explore each module directly from the workspace navigation or open an area below.
            </p>
          </div>
          <button
            type="button"
            (click)="openBookingWizard.emit(undefined)"
            class="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            Schedule New Service Slot
          </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div class="p-5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between gap-4">
            <div class="space-y-2">
              <h3 class="text-base font-bold text-slate-900">
                01. Four-Stage Service Bay &amp; Calendar Planning
              </h3>
              <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Track every truck from unbooked preventive alerts through preliminary proposals, confirmed bay slots, and active repairs without double-booking mechanics.
              </p>
            </div>
            <div class="flex items-center justify-between pt-3 border-t border-slate-200 text-xs">
              <span class="font-mono text-slate-600 tabular-nums">{{ bookings.length }} tracked service events</span>
              <button
                type="button"
                (click)="navigateTab.emit('calendar')"
                class="font-semibold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Open Calendar</span>
                <lucide-icon name="arrow-right" class="w-3.5 h-3.5"></lucide-icon>
              </button>
            </div>
          </div>

          <div class="p-5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between gap-4">
            <div class="space-y-2">
              <h3 class="text-base font-bold text-slate-900">
                02. Graphical Fleet &amp; Financial Analysis
              </h3>
              <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Inspect interactive charts across truck categories, GPS status utilization, service bay bottlenecks, spare-parts threshold health, and parts-vs-labour invoice revenue.
              </p>
            </div>
            <div class="flex items-center justify-between pt-3 border-t border-slate-200 text-xs">
              <span class="font-mono text-slate-600 tabular-nums">4 interactive chart modules</span>
              <button
                type="button"
                (click)="navigateTab.emit('analysis')"
                class="font-semibold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Launch Analysis</span>
                <lucide-icon name="arrow-right" class="w-3.5 h-3.5"></lucide-icon>
              </button>
            </div>
          </div>

          <div class="p-5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between gap-4">
            <div class="space-y-2">
              <h3 class="text-base font-bold text-slate-900">
                03. Spare Parts Ledger &amp; GST Invoicing
              </h3>
              <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Reserve estimated parts on service templates, record actual bay consumption, deduct stock atomically when issuing PDF/print invoices, and reverse cleanly on cancellations.
              </p>
            </div>
            <div class="flex items-center justify-between pt-3 border-t border-slate-200 text-xs">
              <span class="font-mono text-slate-600 tabular-nums">{{ inventory.length }} active catalog SKUs</span>
              <button
                type="button"
                (click)="navigateTab.emit('inventory')"
                class="font-semibold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Open Inventory</span>
                <lucide-icon name="arrow-right" class="w-3.5 h-3.5"></lucide-icon>
              </button>
            </div>
          </div>

          <div class="p-5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between gap-4">
            <div class="space-y-2">
              <h3 class="text-base font-bold text-slate-900">
                04. Simulated Corridor GPS &amp; Gmail Dispatch
              </h3>
              <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Monitor truck positions across regional corridors, simulate live GPS pings, and send pre-filled invoices or supplier reorder requests via authenticated Gmail.
              </p>
            </div>
            <div class="flex items-center justify-between pt-3 border-t border-slate-200 text-xs">
              <span class="font-mono text-slate-600 tabular-nums">{{ vehicles.length }} GPS-tracked units</span>
              <button
                type="button"
                (click)="navigateTab.emit('gmail')"
                class="font-semibold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Open Gmail</span>
                <lucide-icon name="arrow-right" class="w-3.5 h-3.5"></lucide-icon>
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- Commercial Fleet Categories Coverage -->
      <section class="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 class="text-lg font-bold tracking-tight text-slate-900">
              Fleet coverage across six heavy commercial categories
            </h2>
            <p class="text-xs text-slate-500 mt-0.5">
              Select a category to inspect registered vehicles or review category distribution in Analysis.
            </p>
          </div>
          <button
            type="button"
            (click)="navigateTab.emit('vehicles')"
            class="text-xs font-semibold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Browse Full Fleet Registry</span>
            <lucide-icon name="arrow-right" class="w-3.5 h-3.5"></lucide-icon>
          </button>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          @for (cat of categorySummaries; track cat.id) {
            <button
              type="button"
              (click)="navigateTab.emit('vehicles')"
              class="text-left p-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white hover:border-slate-300 transition-colors flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div class="h-16 rounded-lg bg-slate-100 border border-slate-200/80 flex items-center justify-center p-2">
                <img
                  [src]="cat.imagePath"
                  [alt]="cat.label"
                  referrerPolicy="no-referrer"
                  class="max-h-full max-w-full object-contain mix-blend-multiply"
                />
              </div>
              <div>
                <p class="text-xs font-bold text-slate-900 truncate">{{ cat.label }}</p>
                <p class="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                  {{ cat.count }} unit{{ cat.count === 1 ? '' : 's' }}
                </p>
              </div>
            </button>
          }
        </div>
      </section>
    </div>
  `,
})
export class HomeOverviewComponent {
  @Input() garageConfig!: GarageConfig;
  @Input() vehicles: Vehicle[] = [];
  @Input() bookings: ServiceBooking[] = [];
  @Input() inventory: InventoryItem[] = [];
  @Input() invoices: Invoice[] = [];
  @Input() totalInventoryValue = 0;

  @Output() navigateTab = new EventEmitter<ActiveNavTab>();
  @Output() openBookingWizard = new EventEmitter<string | undefined>();

  corridorImageError = false;

  get onRouteCount(): number {
    return this.vehicles.filter((v) => v.telemetryLocation?.gpsStatus === 'On Route').length;
  }

  get inBayCount(): number {
    return this.vehicles.filter((v) => v.telemetryLocation?.gpsStatus === 'In Garage Bay').length;
  }

  get totalFleetKm(): number {
    return this.vehicles.reduce((sum, v) => sum + (v.odometer || 0), 0);
  }

  get inProgressJobs(): number {
    return this.bookings.filter((b) => b.workflowColumn === 'in_progress').length;
  }

  get preliminaryJobs(): number {
    return this.bookings.filter((b) => b.workflowColumn === 'preliminary_bookings').length;
  }

  get alertStockCount(): number {
    return this.inventory.filter((i) => i.isActive && i.quantityOnHand < i.minimumStock).length;
  }

  get activeInvoices(): Invoice[] {
    return this.invoices.filter((i) => i.status === 'active');
  }

  get activeInvoicesCount(): number {
    return this.activeInvoices.length;
  }

  get activeInvoiceRevenue(): number {
    return Math.round(
      this.activeInvoices.reduce((sum, inv) => sum + (inv.finalPayableAmount || 0), 0)
    );
  }

  get categorySummaries(): Array<{
    id: VehicleCategory;
    label: string;
    imagePath: string;
    count: number;
  }> {
    const keys: VehicleCategory[] = [
      'box_truck',
      'container_truck',
      'dump_truck',
      'concrete_mixer',
      'flatbed_trailer',
      'tanker_truck',
    ];
    return keys.map((id) => ({
      id,
      label: VEHICLE_CATEGORY_META[id].label,
      imagePath: VEHICLE_CATEGORY_META[id].imagePath,
      count: this.vehicles.filter((v) => v.category === id).length,
    }));
  }
}
