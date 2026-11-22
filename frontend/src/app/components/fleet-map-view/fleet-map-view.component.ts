import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Output,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { FleetApiService } from '../../services/fleet-api.service';
import { GmailService } from '../../services/gmail.service';
import {
  GarageConfig,
  TruckGpsStatus,
  VEHICLE_CATEGORY_META,
  Vehicle,
} from '../../models/fleet.models';

@Component({
  selector: 'app-fleet-map-view',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="space-y-4">
      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-200">
        <div>
          <p class="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            SIMULATED TELEMETRY &amp; DISPATCH TRACKING · {{ garageConfig.garageName.toUpperCase() }}
          </p>
          <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-0.5 flex items-center gap-2">
            <lucide-icon name="map-pin" class="w-5 h-5 text-slate-700"></lucide-icon>
            <span>Live Fleet Location Map</span>
          </h1>
          <p class="text-xs text-slate-500 mt-0.5">
            Track commercial trucks across regional freight corridors, yard staging, and active workshop bays
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            (click)="toggleAutoTick()"
            [class]="
              'flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold border transition-colors ' +
              (autoTickEnabled
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50')
            "
          >
            <span
              [class]="
                'w-2 h-2 rounded-full ' +
                (autoTickEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400')
              "
            ></span>
            <span>{{ autoTickEnabled ? 'Auto-Ping On' : 'Auto-Ping Off' }}</span>
          </button>

          <button
            type="button"
            (click)="triggerGpsTick()"
            [disabled]="isSimulating"
            class="flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-bold bg-slate-800 hover:bg-slate-900 text-white shadow-2xs transition-colors disabled:opacity-50"
          >
            <lucide-icon name="refresh-cw" class="w-3.5 h-3.5"></lucide-icon>
            <span>{{ isSimulating ? 'Updating GPS...' : 'Simulate GPS Ping' }}</span>
          </button>
        </div>
      </div>

      <!-- Status Summary Strip -->
      <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        @for (st of statusFilters; track st.id) {
          <button
            type="button"
            (click)="statusFilter = st.id"
            [class]="
              'p-3 rounded-lg border text-left transition-all flex items-center justify-between ' +
              (statusFilter === st.id
                ? 'bg-slate-800 text-white border-slate-800 shadow-xs'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300')
            "
          >
            <div>
              <div
                [class]="
                  'text-[10px] font-bold uppercase tracking-wider ' +
                  (statusFilter === st.id ? 'text-slate-300' : 'text-slate-500')
                "
              >
                {{ st.label }}
              </div>
              <div class="text-lg font-black font-mono mt-0.5">
                {{ countByStatus(st.id) }}
              </div>
            </div>
            <span [class]="'w-2.5 h-2.5 rounded-full ' + st.dotClass"></span>
          </button>
        }
      </div>

      <!-- Main Map + Fleet List Grid -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <!-- Left Fleet Telemetry Roster -->
        <div class="xl:col-span-4 bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs flex flex-col max-h-[640px]">
          <div class="p-3 bg-slate-50 border-b border-slate-200 space-y-2">
            <div class="relative">
              <lucide-icon
                name="search"
                class="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              ></lucide-icon>
              <input
                type="text"
                [(ngModel)]="search"
                placeholder="Search plate, hub, or corridor..."
                class="w-full bg-white border border-slate-200 rounded-md py-1.5 pl-8 pr-3 text-xs focus:outline-hidden focus:ring-1 focus:ring-slate-500"
              />
            </div>
          </div>

          <div class="overflow-y-auto divide-y divide-slate-100 flex-1">
            @for (v of filteredVehicles; track v.id) {
              <button
                type="button"
                (click)="selectedId = v.id"
                [class]="
                  'w-full p-3 text-left transition-colors flex items-center gap-3 ' +
                  (selectedVehicle?.id === v.id
                    ? 'bg-slate-100 border-l-4 border-l-slate-800'
                    : 'hover:bg-slate-50')
                "
              >
                <div class="w-16 h-11 rounded-md bg-gradient-to-br from-slate-100 to-slate-200/70 border border-slate-200 flex items-center justify-center p-1 shrink-0">
                  <img
                    [src]="getMeta(v).imagePath"
                    [alt]="getMeta(v).label"
                    class="max-h-full max-w-full object-contain mix-blend-multiply"
                  />
                </div>
                <div class="flex-1 min-w-0">
                  <div class="flex items-center justify-between gap-1.5">
                    <span class="font-mono font-bold text-xs text-slate-900 truncate">
                      {{ v.registrationNumber }}
                    </span>
                    <span
                      [class]="
                        'px-1.5 py-0.5 rounded text-[10px] font-bold whitespace-nowrap ' +
                        statusBadgeClass(getLoc(v).gpsStatus)
                      "
                    >
                      {{ getLoc(v).gpsStatus }}
                    </span>
                  </div>
                  <p class="text-[11px] font-semibold text-slate-700 truncate mt-0.5">
                    {{ getLoc(v).hubName }}
                  </p>
                  <div class="flex items-center justify-between text-[10px] text-slate-500 font-mono mt-0.5">
                    <span class="truncate">{{ getLoc(v).corridor }}</span>
                    <span class="font-bold text-slate-700 shrink-0 ml-2">
                      {{ getLoc(v).speedKmh }} km/h
                    </span>
                  </div>
                </div>
              </button>
            }
          </div>
        </div>

        <!-- Right Interactive Map Canvas & Selected Truck Card -->
        <div class="xl:col-span-8 space-y-4">
          <!-- Interactive Simulated Gray Logistics Map -->
          <div class="bg-[#dfe4ea] rounded-xl border border-slate-300 shadow-xs overflow-hidden relative h-[430px] select-none">
            <!-- Map Top Controls Overlay -->
            <div class="absolute top-3 left-3 z-20 flex items-center gap-2 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg px-3 py-1.5 shadow-xs text-[11px]">
              <lucide-icon name="compass" class="w-3.5 h-3.5 text-slate-700"></lucide-icon>
              <span class="font-bold text-slate-800">Bengaluru Freight Corridor (Simulated GPS)</span>
              <span class="text-slate-400">|</span>
              <span class="font-mono text-slate-600">{{ filteredVehicles.length }} Units Visible</span>
            </div>

            <div class="absolute top-3 right-3 z-20 flex items-center gap-1 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg p-1 shadow-xs">
              <button
                type="button"
                (click)="zoomIn()"
                class="p-1.5 rounded hover:bg-slate-100 text-slate-700"
                title="Zoom In"
              >
                <lucide-icon name="zoom-in" class="w-3.5 h-3.5"></lucide-icon>
              </button>
              <button
                type="button"
                (click)="zoomOut()"
                class="p-1.5 rounded hover:bg-slate-100 text-slate-700"
                title="Zoom Out"
              >
                <lucide-icon name="zoom-out" class="w-3.5 h-3.5"></lucide-icon>
              </button>
              <button
                type="button"
                (click)="resetZoom()"
                class="px-2 py-1 rounded hover:bg-slate-100 text-[10px] font-bold text-slate-700"
                title="Reset View"
              >
                Reset
              </button>
            </div>

            <!-- Zoomable Map Layer -->
            <div
              class="w-full h-full relative transition-transform duration-300 origin-center"
              [style.transform]="'scale(' + zoomLevel + ')'"
            >
              <!-- Subtle Industrial Map SVG Background (Roads, Ring Road, Zones, Garage Hub) -->
              <svg
                viewBox="0 0 1000 600"
                preserveAspectRatio="none"
                class="absolute inset-0 w-full h-full"
              >
                <!-- Background terrain -->
                <rect width="1000" height="600" fill="#e5e9ef" />

                <!-- Subtle coordinate grid -->
                <g stroke="#d2d8e2" stroke-width="1" stroke-dasharray="4 4">
                  <line x1="0" y1="120" x2="1000" y2="120" />
                  <line x1="0" y1="240" x2="1000" y2="240" />
                  <line x1="0" y1="360" x2="1000" y2="360" />
                  <line x1="0" y1="480" x2="1000" y2="480" />
                  <line x1="200" y1="0" x2="200" y2="600" />
                  <line x1="400" y1="0" x2="400" y2="600" />
                  <line x1="600" y1="0" x2="600" y2="600" />
                  <line x1="800" y1="0" x2="800" y2="600" />
                </g>

                <!-- Industrial Zone Polygons -->
                <rect x="85" y="135" width="150" height="85" rx="14" fill="#d4dbe5" opacity="0.65" />
                <rect x="615" y="195" width="175" height="95" rx="14" fill="#d4dbe5" opacity="0.65" />
                <rect x="530" y="405" width="190" height="105" rx="14" fill="#cbd5e1" opacity="0.7" />

                <!-- Outer Ring Road Loop -->
                <ellipse
                  cx="480"
                  cy="300"
                  rx="240"
                  ry="155"
                  fill="none"
                  stroke="#f8fafc"
                  stroke-width="11"
                />
                <ellipse
                  cx="480"
                  cy="300"
                  rx="240"
                  ry="155"
                  fill="none"
                  stroke="#94a3b8"
                  stroke-width="2"
                  stroke-dasharray="8 6"
                />

                <!-- NH-48 Tumkur - Nelamangala - Central - Hosur Highway -->
                <path
                  d="M 60 110 Q 310 210, 480 300 T 920 530"
                  fill="none"
                  stroke="#f8fafc"
                  stroke-width="12"
                  stroke-linecap="round"
                />
                <path
                  d="M 60 110 Q 310 210, 480 300 T 920 530"
                  fill="none"
                  stroke="#64748b"
                  stroke-width="2.5"
                />

                <!-- NH-44 Airport - Hebbal - Electronic City - Hosur -->
                <path
                  d="M 650 35 Q 575 185, 535 305 T 690 555"
                  fill="none"
                  stroke="#f8fafc"
                  stroke-width="10"
                  stroke-linecap="round"
                />
                <path
                  d="M 650 35 Q 575 185, 535 305 T 690 555"
                  fill="none"
                  stroke="#64748b"
                  stroke-width="2"
                />

                <!-- NH-275 Mysuru Freight Expressway -->
                <path
                  d="M 480 300 Q 300 350, 90 420"
                  fill="none"
                  stroke="#f8fafc"
                  stroke-width="9"
                  stroke-linecap="round"
                />
                <path
                  d="M 480 300 Q 300 350, 90 420"
                  fill="none"
                  stroke="#94a3b8"
                  stroke-width="1.8"
                />

                <!-- Highway & Zone Labels -->
                <text x="115" y="175" font-size="11" font-weight="700" fill="#475569">PEENYA INDUSTRIAL</text>
                <text x="645" y="245" font-size="11" font-weight="700" fill="#475569">WHITEFIELD ICD</text>
                <text x="545" y="458" font-size="11" font-weight="700" fill="#334155">BOMMASANDRA / GARAGE</text>
                <text x="155" y="95" font-size="10" font-weight="700" fill="#475569">NH-48 MUMBAI CORRIDOR</text>
                <text x="670" y="65" font-size="10" font-weight="700" fill="#475569">NH-44 AIRPORT EXPWY</text>
                <text x="135" y="440" font-size="10" font-weight="700" fill="#475569">NH-275 MYSURU HWY</text>

                <!-- Route line from selected truck to Pitstop Garage -->
                @if (selectedVehicle; as sv) {
                  <line
                    [attr.x1]="projectX(getLoc(sv).lng) * 10"
                    [attr.y1]="projectY(getLoc(sv).lat) * 6"
                    [attr.x2]="projectX(77.6945) * 10"
                    [attr.y2]="projectY(12.8153) * 6"
                    stroke="#0284c7"
                    stroke-width="2.5"
                    stroke-dasharray="6 5"
                  />
                }
              </svg>

              <!-- Central Garage Hub Marker -->
              <div
                class="absolute -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none"
                [style.left.%]="projectX(77.6945)"
                [style.top.%]="projectY(12.8153)"
              >
                <div class="flex flex-col items-center">
                  <div class="w-8 h-8 rounded-lg bg-slate-900 text-cyan-400 border-2 border-white shadow-md flex items-center justify-center">
                    <lucide-icon name="warehouse" class="w-4 h-4"></lucide-icon>
                  </div>
                  <span class="mt-1 px-2 py-0.5 rounded bg-slate-900 text-white text-[9px] font-bold tracking-wide shadow-xs whitespace-nowrap">
                    PITSTOP GARAGE HUB
                  </span>
                </div>
              </div>

              <!-- Truck Markers with Real Truck Images -->
              @for (v of filteredVehicles; track v.id) {
                <button
                  type="button"
                  (click)="selectedId = v.id"
                  class="absolute -translate-x-1/2 -translate-y-1/2 z-20 group focus:outline-hidden transition-all duration-500"
                  [style.left.%]="projectX(getLoc(v).lng)"
                  [style.top.%]="projectY(getLoc(v).lat)"
                  [title]="v.registrationNumber + ' · ' + getLoc(v).hubName"
                >
                  <div class="relative flex flex-col items-center">
                    @if (getLoc(v).gpsStatus === 'On Route') {
                      <span class="absolute -inset-1 rounded-full bg-emerald-400/35 animate-ping pointer-events-none"></span>
                    }
                    <div
                      [class]="
                        'w-12 h-9 rounded-lg bg-white border-2 shadow-md flex items-center justify-center p-1 transition-transform ' +
                        (selectedVehicle?.id === v.id
                          ? 'scale-125 ring-4 ring-cyan-400/40 '
                          : 'group-hover:scale-110 ') +
                        pinBorderClass(getLoc(v).gpsStatus)
                      "
                    >
                      <img
                        [src]="getMeta(v).imagePath"
                        [alt]="getMeta(v).label"
                        class="max-h-full max-w-full object-contain mix-blend-multiply"
                      />
                    </div>
                    <span
                      [class]="
                        'mt-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold shadow-xs whitespace-nowrap ' +
                        (selectedVehicle?.id === v.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-white/95 text-slate-800 border border-slate-300')
                      "
                    >
                      {{ v.registrationNumber }}
                    </span>
                  </div>
                </button>
              }
            </div>

            <!-- Legend Bottom Left -->
            <div class="absolute bottom-3 left-3 z-20 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg px-3 py-1.5 shadow-xs flex flex-wrap items-center gap-3 text-[10px] font-semibold text-slate-700">
              <span class="flex items-center gap-1.5">
                <span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> On Route
              </span>
              <span class="flex items-center gap-1.5">
                <span class="w-2.5 h-2.5 rounded-full bg-blue-600"></span> In Garage Bay
              </span>
              <span class="flex items-center gap-1.5">
                <span class="w-2.5 h-2.5 rounded-full bg-amber-500"></span> Maintenance Due
              </span>
              <span class="flex items-center gap-1.5">
                <span class="w-2.5 h-2.5 rounded-full bg-slate-500"></span> Yard / Idle
              </span>
            </div>
          </div>

          <!-- Selected Truck Telemetry Card -->
          @if (selectedVehicle; as sv) {
            <div class="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs">
              <div class="flex flex-wrap items-start justify-between gap-4">
                <div class="flex items-start gap-4">
                  <div class="w-28 h-20 rounded-xl bg-gradient-to-br from-slate-100 to-slate-200 border border-slate-200 flex items-center justify-center p-2 shrink-0">
                    <img
                      [src]="getMeta(sv).imagePath"
                      [alt]="getMeta(sv).label"
                      class="max-h-full max-w-full object-contain mix-blend-multiply"
                    />
                  </div>
                  <div>
                    <div class="flex flex-wrap items-center gap-2">
                      <h2 class="text-lg font-black font-mono text-slate-900">
                        {{ sv.registrationNumber }}
                      </h2>
                      <span
                        [class]="
                          'px-2 py-0.5 rounded text-[10px] font-bold ' +
                          statusBadgeClass(getLoc(sv).gpsStatus)
                        "
                      >
                        {{ getLoc(sv).gpsStatus }}
                      </span>
                      <span class="text-xs font-semibold text-slate-500">
                        {{ sv.model }} · {{ getMeta(sv).label }}
                      </span>
                    </div>
                    <p class="text-xs font-semibold text-slate-800 mt-1 flex items-center gap-1.5">
                      <lucide-icon name="map-pin" class="w-3.5 h-3.5 text-slate-600"></lucide-icon>
                      <span>{{ getLoc(sv).hubName }} ({{ getLoc(sv).corridor }})</span>
                    </p>
                    <p class="text-[11px] text-slate-500 mt-0.5">
                      Route: {{ getLoc(sv).routeSummary }} · Owner: {{ sv.customerName || 'Commercial Fleet Account' }}
                    </p>
                  </div>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    (click)="selectVehicle.emit(sv.id)"
                    class="px-3 py-1.5 rounded-md text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-800"
                  >
                    Vehicle Profile
                  </button>
                  <button
                    type="button"
                    (click)="openBookingWizard.emit(sv.id)"
                    class="px-3 py-1.5 rounded-md text-xs font-bold bg-slate-800 hover:bg-slate-900 text-white"
                  >
                    Book Service
                  </button>
                  <button
                    type="button"
                    (click)="emailOwner(sv)"
                    class="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300"
                  >
                    <lucide-icon name="mail" class="w-3.5 h-3.5 text-slate-700"></lucide-icon>
                    <span>Email Owner</span>
                  </button>
                </div>
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-100 text-xs">
                <div class="bg-slate-50 rounded-lg p-2.5 border border-slate-200/70">
                  <span class="text-[10px] font-bold uppercase text-slate-500 block">GPS Coordinates</span>
                  <span class="font-mono font-bold text-slate-900">
                    {{ getLoc(sv).lat.toFixed(4) }}, {{ getLoc(sv).lng.toFixed(4) }}
                  </span>
                </div>
                <div class="bg-slate-50 rounded-lg p-2.5 border border-slate-200/70">
                  <span class="text-[10px] font-bold uppercase text-slate-500 block">Live Speed</span>
                  <span class="font-mono font-bold text-slate-900">{{ getLoc(sv).speedKmh }} km/h</span>
                </div>
                <div class="bg-slate-50 rounded-lg p-2.5 border border-slate-200/70">
                  <span class="text-[10px] font-bold uppercase text-slate-500 block">Odometer</span>
                  <span class="font-mono font-bold text-slate-900">{{ sv.odometer.toLocaleString() }} km</span>
                </div>
                <div class="bg-slate-50 rounded-lg p-2.5 border border-slate-200/70">
                  <span class="text-[10px] font-bold uppercase text-slate-500 block">Next Service</span>
                  <span class="font-mono font-bold text-slate-900">{{ sv.nextServiceDate }}</span>
                </div>
              </div>
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class FleetMapViewComponent implements OnInit, OnChanges, OnDestroy {
  private readonly fleetApi = inject(FleetApiService);
  private readonly gmail = inject(GmailService);

  @Input() vehicles: Vehicle[] = [];
  @Input() garageConfig!: GarageConfig;
  @Output() selectVehicle = new EventEmitter<string>();
  @Output() openBookingWizard = new EventEmitter<string | undefined>();

  search = '';
  statusFilter: 'all' | TruckGpsStatus = 'all';
  selectedId = '';
  zoomLevel = 1;
  isSimulating = false;
  autoTickEnabled = false;
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  readonly statusFilters: Array<{
    id: 'all' | TruckGpsStatus;
    label: string;
    dotClass: string;
  }> = [
    { id: 'all', label: 'All Trucks', dotClass: 'bg-slate-400' },
    { id: 'On Route', label: 'On Route', dotClass: 'bg-emerald-500' },
    { id: 'In Garage Bay', label: 'In Garage Bay', dotClass: 'bg-blue-600' },
    { id: 'Maintenance Due', label: 'Maintenance Due', dotClass: 'bg-amber-500' },
    { id: 'Yard / Idle', label: 'Yard / Idle', dotClass: 'bg-slate-500' },
  ];

  ngOnInit(): void {
    if (!this.selectedId && this.vehicles.length > 0) {
      this.selectedId = this.vehicles[0].id;
    }
  }

  ngOnChanges(): void {
    if (!this.selectedId && this.vehicles.length > 0) {
      this.selectedId = this.vehicles[0].id;
    }
  }

  ngOnDestroy(): void {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  get filteredVehicles(): Vehicle[] {
    const q = this.search.trim().toLowerCase();
    return this.vehicles.filter((v) => {
      const loc = this.getLoc(v);
      const matchesStatus = this.statusFilter === 'all' || loc.gpsStatus === this.statusFilter;
      const matchesSearch =
        q === '' ||
        v.registrationNumber.toLowerCase().includes(q) ||
        v.model.toLowerCase().includes(q) ||
        loc.hubName.toLowerCase().includes(q) ||
        loc.corridor.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }

  get selectedVehicle(): Vehicle | null {
    return (
      this.vehicles.find((v) => v.id === this.selectedId) ||
      this.filteredVehicles[0] ||
      null
    );
  }

  getMeta(v: Vehicle) {
    return VEHICLE_CATEGORY_META[v.category];
  }

  getLoc(v: Vehicle) {
    return (
      v.telemetryLocation || {
        lat: 12.95,
        lng: 77.6,
        hubName: 'Bengaluru Logistics Hub',
        corridor: v.equipmentGroup,
        speedKmh: 0,
        headingDeg: 90,
        gpsStatus: 'Yard / Idle' as TruckGpsStatus,
        routeSummary: 'Standby',
        lastUpdated: new Date().toISOString(),
      }
    );
  }

  countByStatus(id: 'all' | TruckGpsStatus): number {
    if (id === 'all') return this.vehicles.length;
    return this.vehicles.filter((v) => this.getLoc(v).gpsStatus === id).length;
  }

  // Project Bengaluru corridor lat/lng bounds into 8%..92% map coordinates
  projectX(lng: number): number {
    const minLng = 77.40;
    const maxLng = 77.88;
    const pct = ((lng - minLng) / (maxLng - minLng)) * 84 + 8;
    return Math.max(8, Math.min(92, pct));
  }

  projectY(lat: number): number {
    const minLat = 12.70;
    const maxLat = 13.24;
    const pct = (1 - (lat - minLat) / (maxLat - minLat)) * 80 + 10;
    return Math.max(10, Math.min(90, pct));
  }

  pinBorderClass(status: TruckGpsStatus): string {
    switch (status) {
      case 'On Route':
        return 'border-emerald-500';
      case 'In Garage Bay':
        return 'border-blue-600';
      case 'Maintenance Due':
        return 'border-amber-500';
      default:
        return 'border-slate-500';
    }
  }

  statusBadgeClass(status: TruckGpsStatus): string {
    switch (status) {
      case 'On Route':
        return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
      case 'In Garage Bay':
        return 'bg-blue-50 text-blue-700 border border-blue-200';
      case 'Maintenance Due':
        return 'bg-amber-50 text-amber-800 border border-amber-200';
      default:
        return 'bg-slate-100 text-slate-700 border border-slate-200';
    }
  }

  zoomIn(): void {
    this.zoomLevel = Math.min(1.5, Math.round((this.zoomLevel + 0.15) * 100) / 100);
  }

  zoomOut(): void {
    this.zoomLevel = Math.max(0.85, Math.round((this.zoomLevel - 0.15) * 100) / 100);
  }

  resetZoom(): void {
    this.zoomLevel = 1;
  }

  async triggerGpsTick(): Promise<void> {
    if (this.isSimulating) return;
    this.isSimulating = true;
    await this.fleetApi.simulateFleetGpsTick();
    this.isSimulating = false;
  }

  toggleAutoTick(): void {
    this.autoTickEnabled = !this.autoTickEnabled;
    if (this.autoTickEnabled) {
      this.tickTimer = setInterval(() => {
        void this.fleetApi.simulateFleetGpsTick();
      }, 4500);
    } else if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  emailOwner(v: Vehicle): void {
    const loc = this.getLoc(v);
    this.gmail.openComposeWithDraft({
      to: v.customerEmail || '',
      subject: `Fleet Dispatch & Service Update — ${v.registrationNumber} (${v.model})`,
      contextLabel: `Vehicle ${v.registrationNumber}`,
      body: `Hello ${v.customerName || 'Fleet Team'},\n\nHere is the latest status update for truck ${v.registrationNumber} (${v.model}):\n\n• Current Location: ${loc.hubName} (${loc.corridor})\n• Telemetry Status: ${loc.gpsStatus} (${loc.speedKmh} km/h)\n• Odometer: ${v.odometer.toLocaleString()} km\n• Next Scheduled Service: ${v.nextServiceDate}\n\nPlease let us know if you would like to confirm or reschedule the next workshop slot at ${this.garageConfig.garageName}.\n\nBest regards,\n${this.garageConfig.garageName}\n${this.garageConfig.phone}`,
    });
  }
}
