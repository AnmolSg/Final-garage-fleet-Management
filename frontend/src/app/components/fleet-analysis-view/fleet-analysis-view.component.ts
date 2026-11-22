import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import Chart from 'chart.js/auto';
import {
  GarageConfig,
  InventoryItem,
  Invoice,
  ServiceBooking,
  VEHICLE_CATEGORY_META,
  Vehicle,
  VehicleCategory,
} from '../../models/fleet.models';

@Component({
  selector: 'app-fleet-analysis-view',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="space-y-6 max-w-[1440px] mx-auto">
      <!-- Page Header & Interactive Scope Controls -->
      <div class="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <p class="text-xs font-medium text-slate-500">
            {{ garageConfig.garageName }} · Graphical Analytics
          </p>
          <h1 class="text-2xl font-bold tracking-tight text-slate-900 mt-0.5">
            Fleet &amp; Garage Performance Analysis
          </h1>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <div class="relative">
            <select
              [(ngModel)]="selectedGroup"
              (ngModelChange)="rebuildCharts()"
              aria-label="Filter analysis by equipment group"
              class="appearance-none bg-white border border-slate-300 text-slate-800 text-xs font-semibold py-2 pl-3.5 pr-8 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-800 cursor-pointer"
            >
              <option value="all">All Equipment Groups</option>
              @for (grp of equipmentGroups; track grp) {
                <option [value]="grp">{{ grp }}</option>
              }
            </select>
            <lucide-icon
              name="chevron-down"
              class="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            ></lucide-icon>
          </div>

          <div class="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              (click)="fleetChartMode = 'category'; rebuildFleetChart()"
              [class]="
                'px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ' +
                (fleetChartMode === 'category'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900')
              "
            >
              By Category
            </button>
            <button
              type="button"
              (click)="fleetChartMode = 'gps'; rebuildFleetChart()"
              [class]="
                'px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ' +
                (fleetChartMode === 'gps'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900')
              "
            >
              By GPS Status
            </button>
          </div>
        </div>
      </div>

      <!-- Analytical KPI Strip -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-white rounded-xl border border-slate-200 p-4">
          <p class="text-xs font-medium text-slate-500">Analyzed Fleet Units</p>
          <p class="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {{ scopedVehicles.length }}
          </p>
          <p class="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
            Avg {{ avgOdometer.toLocaleString('en-IN') }} km / truck
          </p>
        </div>

        <div class="bg-white rounded-xl border border-slate-200 p-4">
          <p class="text-xs font-medium text-slate-500">Active Route Utilization</p>
          <p class="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {{ onRoutePercent }}%
          </p>
          <p class="text-xs text-emerald-700 font-medium mt-1.5 font-mono tabular-nums">
            {{ onRouteVehiclesCount }} of {{ scopedVehicles.length }} trucks moving
          </p>
        </div>

        <div class="bg-white rounded-xl border border-slate-200 p-4">
          <p class="text-xs font-medium text-slate-500">Inventory Retail Margin Potential</p>
          <p class="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {{ garageConfig.currencySymbol }}{{ inventoryRetailValue.toLocaleString('en-IN') }}
          </p>
          <p class="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
            Cost basis {{ garageConfig.currencySymbol }}{{ inventoryCostValue.toLocaleString('en-IN') }}
          </p>
        </div>

        <div class="bg-white rounded-xl border border-slate-200 p-4">
          <p class="text-xs font-medium text-slate-500">Total Active Billed Revenue</p>
          <p class="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {{ garageConfig.currencySymbol }}{{ totalBilledRevenue.toLocaleString('en-IN') }}
          </p>
          <p class="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
            {{ paidInvoicesCount }}/{{ activeInvoices.length }} invoices fully paid
          </p>
        </div>
      </div>

      <!-- Primary Graphical Analysis Grid (2x2 Chart.js Visuals) -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- Chart 1: Fleet Distribution (Category / GPS Status) -->
        <div class="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between">
          <div class="flex items-start justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h2 class="text-sm font-bold text-slate-900">
                {{ fleetChartMode === 'category' ? 'Fleet Composition by Truck Category' : 'Live Fleet Telemetry Distribution' }}
              </h2>
              <p class="text-xs text-slate-500 mt-0.5">
                Unit share across {{ scopedVehicles.length }} filtered commercial vehicles
              </p>
            </div>
            <lucide-icon name="chart-pie" class="w-4 h-4 text-slate-500 shrink-0"></lucide-icon>
          </div>
          <div class="relative h-64 pt-4">
            <canvas #fleetCompositionCanvas></canvas>
          </div>
        </div>

        <!-- Chart 2: Workshop Pipeline & Maintenance Backlog -->
        <div class="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between">
          <div class="flex items-start justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h2 class="text-sm font-bold text-slate-900">
                Workshop Service Pipeline &amp; Open Defects
              </h2>
              <p class="text-xs text-slate-500 mt-0.5">
                Bookings by workflow stage compared with open maintenance checklist items
              </p>
            </div>
            <lucide-icon name="chart-column" class="w-4 h-4 text-slate-500 shrink-0"></lucide-icon>
          </div>
          <div class="relative h-64 pt-4">
            <canvas #workflowPipelineCanvas></canvas>
          </div>
        </div>

        <!-- Chart 3: Spare Parts Stock vs Minimum Threshold -->
        <div class="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between">
          <div class="flex items-start justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h2 class="text-sm font-bold text-slate-900">
                Spare Parts Stock vs Minimum Threshold
              </h2>
              <p class="text-xs text-slate-500 mt-0.5">
                Units on hand versus safety reorder thresholds across spare-part categories
              </p>
            </div>
            <lucide-icon name="package" class="w-4 h-4 text-slate-500 shrink-0"></lucide-icon>
          </div>
          <div class="relative h-64 pt-4">
            <canvas #inventoryHealthCanvas></canvas>
          </div>
        </div>

        <!-- Chart 4: Revenue Breakdown (Parts, Labour, Additional Services, Tax) -->
        <div class="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between">
          <div class="flex items-start justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h2 class="text-sm font-bold text-slate-900">
                Invoice Revenue &amp; Cost Component Breakdown
              </h2>
              <p class="text-xs text-slate-500 mt-0.5">
                Parts billed, workshop labour, additional services, and collected GST
              </p>
            </div>
            <lucide-icon name="trending-up" class="w-4 h-4 text-slate-500 shrink-0"></lucide-icon>
          </div>
          <div class="relative h-64 pt-4">
            <canvas #revenueBreakdownCanvas></canvas>
          </div>
        </div>
      </div>

      <!-- Fleet Mileage & Maintenance Readiness Analytical Table -->
      <div class="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div class="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-sm font-bold text-slate-900">
              Vehicle Mileage, Engine Hours &amp; Service Readiness Matrix
            </h2>
            <p class="text-xs text-slate-500 mt-0.5">
              Click any row to inspect full vehicle diagnostics or schedule service
            </p>
          </div>
          <span class="text-xs font-mono tabular-nums text-slate-500">
            Showing {{ scopedVehicles.length }} vehicles sorted by odometer
          </span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <tr>
                <th class="py-3 px-4">Vehicle</th>
                <th class="py-3 px-3">Category &amp; Group</th>
                <th class="py-3 px-3">Telemetry Status</th>
                <th class="py-3 px-3 text-right">Odometer</th>
                <th class="py-3 px-3 text-right">Engine Hours</th>
                <th class="py-3 px-3 text-right">Delayed Tasks</th>
                <th class="py-3 px-4 text-right">Next Service</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @if (sortedScopedVehicles.length === 0) {
                <tr>
                  <td colspan="7" class="py-8 text-center text-slate-400">
                    No vehicles match the selected equipment group filter.
                  </td>
                </tr>
              } @else {
                @for (v of sortedScopedVehicles; track v.id) {
                  <tr
                    (click)="selectVehicle.emit(v.id)"
                    class="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td class="py-2.5 px-4">
                      <div class="flex items-center gap-3">
                        <div class="w-12 h-9 rounded bg-slate-100 border border-slate-200 flex items-center justify-center p-1 shrink-0">
                          <img
                            [src]="getCategoryMeta(v.category).imagePath"
                            [alt]="v.model"
                            referrerPolicy="no-referrer"
                            class="max-h-full max-w-full object-contain mix-blend-multiply"
                          />
                        </div>
                        <div>
                          <div class="font-mono font-bold text-slate-900">{{ v.registrationNumber }}</div>
                          <div class="text-[11px] text-slate-500">{{ v.model }}</div>
                        </div>
                      </div>
                    </td>
                    <td class="py-2.5 px-3 text-slate-700">
                      {{ getCategoryMeta(v.category).label }} · {{ v.equipmentGroup }}
                    </td>
                    <td class="py-2.5 px-3 text-slate-700">
                      {{ v.telemetryLocation?.gpsStatus || 'Yard / Idle' }}
                      @if (v.telemetryLocation) {
                        <span class="text-slate-400"> · {{ v.telemetryLocation.hubName }}</span>
                      }
                    </td>
                    <td class="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {{ v.odometer.toLocaleString('en-IN') }} km
                    </td>
                    <td class="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {{ v.engineRunningHours.toLocaleString('en-IN') }} hrs
                    </td>
                    <td
                      [class]="
                        'py-2.5 px-3 text-right font-mono tabular-nums font-semibold ' +
                        (getDelayedCount(v) > 0 ? 'text-rose-700' : 'text-emerald-700')
                      "
                    >
                      {{ getDelayedCount(v) }}
                    </td>
                    <td class="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {{ v.nextServiceDate }}
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class FleetAnalysisViewComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() vehicles: Vehicle[] = [];
  @Input() bookings: ServiceBooking[] = [];
  @Input() inventory: InventoryItem[] = [];
  @Input() invoices: Invoice[] = [];
  @Input() garageConfig!: GarageConfig;

  @Output() selectVehicle = new EventEmitter<string>();

  @ViewChild('fleetCompositionCanvas') fleetCanvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('workflowPipelineCanvas') workflowCanvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('inventoryHealthCanvas') inventoryCanvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('revenueBreakdownCanvas') revenueCanvasRef?: ElementRef<HTMLCanvasElement>;

  selectedGroup = 'all';
  fleetChartMode: 'category' | 'gps' = 'category';

  private fleetChart: Chart | null = null;
  private workflowChart: Chart | null = null;
  private inventoryChart: Chart | null = null;
  private revenueChart: Chart | null = null;
  private viewReady = false;

  ngAfterViewInit(): void {
    this.viewReady = true;
    this.rebuildCharts();
  }

  ngOnChanges(): void {
    if (this.viewReady) {
      this.rebuildCharts();
    }
  }

  ngOnDestroy(): void {
    this.destroyCharts();
  }

  get equipmentGroups(): string[] {
    return Array.from(new Set(this.vehicles.map((v) => v.equipmentGroup))).sort();
  }

  get scopedVehicles(): Vehicle[] {
    if (this.selectedGroup === 'all') return this.vehicles;
    return this.vehicles.filter((v) => v.equipmentGroup === this.selectedGroup);
  }

  get sortedScopedVehicles(): Vehicle[] {
    return [...this.scopedVehicles].sort((a, b) => (b.odometer || 0) - (a.odometer || 0));
  }

  get scopedBookings(): ServiceBooking[] {
    if (this.selectedGroup === 'all') return this.bookings;
    return this.bookings.filter((b) => b.equipmentGroup === this.selectedGroup);
  }

  get avgOdometer(): number {
    if (this.scopedVehicles.length === 0) return 0;
    const total = this.scopedVehicles.reduce((sum, v) => sum + (v.odometer || 0), 0);
    return Math.round(total / this.scopedVehicles.length);
  }

  get onRouteVehiclesCount(): number {
    return this.scopedVehicles.filter((v) => v.telemetryLocation?.gpsStatus === 'On Route').length;
  }

  get onRoutePercent(): number {
    if (this.scopedVehicles.length === 0) return 0;
    return Math.round((this.onRouteVehiclesCount / this.scopedVehicles.length) * 100);
  }

  get inventoryCostValue(): number {
    return Math.round(
      this.inventory
        .filter((i) => i.isActive)
        .reduce((sum, i) => sum + i.quantityOnHand * i.purchaseCost, 0)
    );
  }

  get inventoryRetailValue(): number {
    return Math.round(
      this.inventory
        .filter((i) => i.isActive)
        .reduce((sum, i) => sum + i.quantityOnHand * i.sellingPrice, 0)
    );
  }

  get activeInvoices(): Invoice[] {
    return this.invoices.filter((i) => i.status === 'active');
  }

  get totalBilledRevenue(): number {
    return Math.round(
      this.activeInvoices.reduce((sum, inv) => sum + (inv.finalPayableAmount || 0), 0)
    );
  }

  get paidInvoicesCount(): number {
    return this.activeInvoices.filter((i) => i.paymentStatus === 'Paid').length;
  }

  getCategoryMeta(cat: VehicleCategory) {
    return VEHICLE_CATEGORY_META[cat];
  }

  getDelayedCount(v: Vehicle): number {
    return v.maintenanceChecklist.filter((m) => m.status === 'delayed').length;
  }

  private destroyCharts(): void {
    this.fleetChart?.destroy();
    this.workflowChart?.destroy();
    this.inventoryChart?.destroy();
    this.revenueChart?.destroy();
    this.fleetChart = null;
    this.workflowChart = null;
    this.inventoryChart = null;
    this.revenueChart = null;
  }

  rebuildCharts(): void {
    if (!this.viewReady) return;
    this.rebuildFleetChart();
    this.rebuildWorkflowChart();
    this.rebuildInventoryChart();
    this.rebuildRevenueChart();
  }

  rebuildFleetChart(): void {
    const canvas = this.fleetCanvasRef?.nativeElement;
    if (!canvas) return;
    this.fleetChart?.destroy();

    if (this.fleetChartMode === 'category') {
      const cats: VehicleCategory[] = [
        'box_truck',
        'container_truck',
        'dump_truck',
        'concrete_mixer',
        'flatbed_trailer',
        'tanker_truck',
      ];
      const labels = cats.map((c) => VEHICLE_CATEGORY_META[c].label);
      const data = cats.map((c) => this.scopedVehicles.filter((v) => v.category === c).length);

      this.fleetChart = new Chart(canvas, {
        type: 'doughnut',
        data: {
          labels,
          datasets: [
            {
              data,
              backgroundColor: ['#0f172a', '#0284c7', '#475569', '#d97706', '#059669', '#64748b'],
              borderWidth: 2,
              borderColor: '#ffffff',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '62%',
          plugins: {
            legend: {
              position: 'right',
              labels: { boxWidth: 12, font: { size: 11 } },
            },
          },
        },
      });
    } else {
      const statuses = ['On Route', 'In Garage Bay', 'Maintenance Due', 'Yard / Idle'] as const;
      const counts = statuses.map(
        (st) =>
          this.scopedVehicles.filter(
            (v) => (v.telemetryLocation?.gpsStatus || 'Yard / Idle') === st
          ).length
      );

      this.fleetChart = new Chart(canvas, {
        type: 'doughnut',
        data: {
          labels: [...statuses],
          datasets: [
            {
              data: counts,
              backgroundColor: ['#16a34a', '#0284c7', '#d97706', '#64748b'],
              borderWidth: 2,
              borderColor: '#ffffff',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '62%',
          plugins: {
            legend: {
              position: 'right',
              labels: { boxWidth: 12, font: { size: 11 } },
            },
          },
        },
      });
    }
  }

  private rebuildWorkflowChart(): void {
    const canvas = this.workflowCanvasRef?.nativeElement;
    if (!canvas) return;
    this.workflowChart?.destroy();

    const stages = [
      { id: 'service_events_to_book', label: 'To Book' },
      { id: 'preliminary_bookings', label: 'Preliminary' },
      { id: 'confirmed_bookings', label: 'Confirmed' },
      { id: 'in_progress', label: 'In Bay' },
    ] as const;

    const stageCounts = stages.map(
      (s) => this.scopedBookings.filter((b) => b.workflowColumn === s.id).length
    );

    const openDelayed = this.scopedVehicles.reduce(
      (sum, v) => sum + v.maintenanceChecklist.filter((m) => m.status === 'delayed').length,
      0
    );
    const openRepairs = this.scopedVehicles.reduce(
      (sum, v) => sum + v.repairChecklist.filter((r) => !r.resolved).length,
      0
    );

    this.workflowChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: [...stages.map((s) => s.label), 'Delayed Tasks', 'Open Repairs'],
        datasets: [
          {
            label: 'Count',
            data: [...stageCounts, openDelayed, openRepairs],
            backgroundColor: ['#64748b', '#d97706', '#0284c7', '#0f172a', '#dc2626', '#ea580c'],
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { precision: 0, font: { size: 11 } },
            grid: { color: '#f1f5f9' },
          },
          x: {
            ticks: { font: { size: 11 } },
            grid: { display: false },
          },
        },
      },
    });
  }

  private rebuildInventoryChart(): void {
    const canvas = this.inventoryCanvasRef?.nativeElement;
    if (!canvas) return;
    this.inventoryChart?.destroy();

    const activeInv = this.inventory.filter((i) => i.isActive);
    const categories = Array.from(new Set(activeInv.map((i) => i.category))).slice(0, 7);

    const onHandData = categories.map((cat) =>
      activeInv
        .filter((i) => i.category === cat)
        .reduce((sum, i) => sum + Math.round(i.quantityOnHand), 0)
    );
    const minData = categories.map((cat) =>
      activeInv
        .filter((i) => i.category === cat)
        .reduce((sum, i) => sum + Math.round(i.minimumStock), 0)
    );

    this.inventoryChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: categories,
        datasets: [
          {
            label: 'On Hand Qty',
            data: onHandData,
            backgroundColor: '#0f172a',
            borderRadius: 5,
          },
          {
            label: 'Min Threshold',
            data: minData,
            backgroundColor: '#cbd5e1',
            borderRadius: 5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'top',
            align: 'end',
            labels: { boxWidth: 12, font: { size: 11 } },
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { precision: 0, font: { size: 11 } },
            grid: { color: '#f1f5f9' },
          },
          x: {
            ticks: { font: { size: 10 } },
            grid: { display: false },
          },
        },
      },
    });
  }

  private rebuildRevenueChart(): void {
    const canvas = this.revenueCanvasRef?.nativeElement;
    if (!canvas) return;
    this.revenueChart?.destroy();

    const active = this.activeInvoices;
    const partsTotal = Math.round(
      active.reduce((sum, i) => sum + (i.materialsSubtotal || 0), 0)
    );
    const labourTotal = Math.round(active.reduce((sum, i) => sum + (i.labourCharges || 0), 0));
    const addServiceTotal = Math.round(
      active.reduce((sum, i) => sum + (i.additionalServiceCharges || 0), 0)
    );
    const taxTotal = Math.round(active.reduce((sum, i) => sum + (i.taxAmount || 0), 0));

    this.revenueChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: ['Spare Parts', 'Labour', 'Additional Services', 'GST / Tax'],
        datasets: [
          {
            label: `Amount (${this.garageConfig.currencySymbol})`,
            data: [partsTotal, labourTotal, addServiceTotal, taxTotal],
            backgroundColor: ['#0284c7', '#0f172a', '#475569', '#16a34a'],
            borderRadius: 6,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
        },
        scales: {
          x: {
            beginAtZero: true,
            ticks: { font: { size: 11 } },
            grid: { color: '#f1f5f9' },
          },
          y: {
            ticks: { font: { size: 11 } },
            grid: { display: false },
          },
        },
      },
    });
  }
}
