import { pool } from '../config/database.js';
import { mapDatabaseRows } from '../db/row-mappers.js';
import type { PoolClient } from 'pg';
import {
  FleetBootstrapState,
  ServiceTemplateMaterial,
  FleetNotification,
  GarageConfig,
  InventoryItem,
  Invoice,
  InvoiceLineItem,
  InvoicePaymentMethod,
  InvoicePaymentStatus,
  JobActualMaterialLine,
  JobAdditionalMaterialLine,
  JobEstimatedMaterialLine,
  MaintenanceItem,
  RepairItem,
  ServiceBooking,
  ServiceHistoryRecord,
  ServiceTemplate,
  StockMovement,
  StockMovementType,
  Supplier,
  Vehicle,
  VehicleCategory,
} from '../types/fleet.js';
import {
  INITIAL_BOOKINGS,
  INITIAL_GARAGE_CONFIG,
  INITIAL_INVENTORY,
  INITIAL_NOTIFICATIONS,
  INITIAL_SERVICE_TEMPLATES,
  INITIAL_STOCK_MOVEMENTS,
  INITIAL_SUPPLIERS,
  INITIAL_VEHICLES,
  VEHICLE_CATEGORY_META,
} from '../data/seedData.js';


export function roundQty(val: number): number {
  return Math.round((Number(val) || 0) * 100) / 100;
}

export function roundMoney(val: number): number {
  return Math.round((Number(val) || 0) * 100) / 100;
}

function cloneData<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

class FleetService {
  private garageConfig: GarageConfig = cloneData(INITIAL_GARAGE_CONFIG);
  private vehicles: Vehicle[] = cloneData(INITIAL_VEHICLES);
  private bookings: ServiceBooking[] = cloneData(INITIAL_BOOKINGS);
  private notifications: FleetNotification[] = cloneData(INITIAL_NOTIFICATIONS);
  private suppliers: Supplier[] = cloneData(INITIAL_SUPPLIERS);
  private inventory: InventoryItem[] = cloneData(INITIAL_INVENTORY);
  private serviceTemplates: ServiceTemplate[] = cloneData(INITIAL_SERVICE_TEMPLATES);
  private invoices: Invoice[] = [];
  private stockMovements: StockMovement[] = cloneData(INITIAL_STOCK_MOVEMENTS);
  private initialized = false;


  async init(): Promise<void> {
    if (this.initialized) return;

    // Read all PostgreSQL tables needed for the application bootstrap.
    const [
      cfgResult,
      suppliersResult,
      inventoryResult,
      templatesResult,
      templateMaterialsResult,
      vehiclesResult,
      bookingsResult,
      invoicesResult,
      invoiceLinesResult,
      movementsResult,
      notificationsResult,
    ] = await Promise.all([
      pool.query('SELECT * FROM garage_config ORDER BY updated_at DESC LIMIT 1'),
      pool.query('SELECT * FROM suppliers ORDER BY created_at DESC'),
      pool.query('SELECT * FROM inventory_items ORDER BY part_name ASC'),
      pool.query('SELECT * FROM service_templates ORDER BY name ASC'),
      pool.query('SELECT * FROM service_template_materials ORDER BY id ASC'),
      pool.query('SELECT * FROM vehicles ORDER BY registration_number ASC'),
      pool.query('SELECT * FROM service_bookings ORDER BY date DESC, start_time ASC'),
      pool.query('SELECT * FROM invoices ORDER BY created_at DESC'),
      pool.query('SELECT * FROM invoice_line_items ORDER BY id ASC'),
      pool.query('SELECT * FROM stock_movements ORDER BY timestamp DESC'),
      pool.query('SELECT * FROM notifications ORDER BY timestamp DESC'),
    ]);

    // Convert PostgreSQL column names and values to application model format.
    const garageConfigs = mapDatabaseRows<GarageConfig>(cfgResult.rows);
    const suppliers = mapDatabaseRows<Supplier>(suppliersResult.rows);
    const inventory = mapDatabaseRows<InventoryItem>(inventoryResult.rows);
    const templates = mapDatabaseRows<ServiceTemplate>(templatesResult.rows);
    const templateMaterials = mapDatabaseRows<{
      id: string;
      templateId: string;
      inventoryItemId: string;
      partName: string;
      sku: string;
      unit: string;
      defaultQuantity: number;
    }>(templateMaterialsResult.rows);
    const vehicles = mapDatabaseRows<Vehicle>(vehiclesResult.rows);
    const bookings = mapDatabaseRows<ServiceBooking>(bookingsResult.rows);
    const invoices = mapDatabaseRows<Invoice>(invoicesResult.rows);
    const invoiceLines = mapDatabaseRows<
      InvoiceLineItem & { invoiceId: string }
    >(invoiceLinesResult.rows);
    const movements = mapDatabaseRows<StockMovement>(movementsResult.rows);
    const notifications = mapDatabaseRows<FleetNotification>(
      notificationsResult.rows
    );

    // Rebuild service-template materials from their related database table.
    const materialsByTemplate = new Map<string, typeof templateMaterials>();

    for (const material of templateMaterials) {
      const existing = materialsByTemplate.get(material.templateId) || [];
      existing.push(material);
      materialsByTemplate.set(material.templateId, existing);
    }

    this.serviceTemplates = templates.map((template) => ({
      ...template,
      materials: materialsByTemplate.get(template.id) || [],
    }));

    // Rebuild invoice line items from their related database table.
    const linesByInvoice = new Map<
      string,
      InvoiceLineItem[]
    >();

    for (const line of invoiceLines) {
      const existing = linesByInvoice.get(line.invoiceId) || [];
      const { invoiceId, ...invoiceLine } = line;
      existing.push(invoiceLine);
      linesByInvoice.set(invoiceId, existing);
    }

    this.invoices = invoices.map((invoice) => ({
      ...invoice,
      lineItems: linesByInvoice.get(invoice.id) || [],
    }));

    // Load the remaining application data.
    if (garageConfigs.length > 0) {
      this.garageConfig = garageConfigs[0];
    }

    this.suppliers = suppliers;
    this.inventory = inventory;
    this.vehicles = vehicles;
    this.bookings = bookings;
    this.stockMovements = movements;
    this.notifications = notifications;

    // Mark initialization complete only after all database reads succeed.
    this.initialized = true;

    console.log('[FleetService] Initialized from PostgreSQL.');
  }


  getBootstrapState(): FleetBootstrapState {
    const vehiclesWithLocation = this.vehicles.map((v, idx) => {
      if (v.telemetryLocation) return v;
      const fallback = INITIAL_VEHICLES[idx % INITIAL_VEHICLES.length]?.telemetryLocation;
      return {
        ...v,
        telemetryLocation: fallback || {
          lat: 12.95,
          lng: 77.6,
          hubName: 'Bengaluru Logistics Hub',
          corridor: 'NH-44 Corridor',
          speedKmh: 0,
          headingDeg: 90,
          gpsStatus: 'Yard / Idle' as const,
          routeSummary: `Assigned to ${this.garageConfig.garageName}`,
          lastUpdated: new Date().toISOString(),
        },
      };
    });
    return {
      garageConfig: cloneData(this.garageConfig),
      vehicles: cloneData(vehiclesWithLocation),
      bookings: cloneData(this.bookings),
      notifications: cloneData(this.notifications),
      suppliers: cloneData(this.suppliers),
      inventory: cloneData(this.inventory),
      serviceTemplates: cloneData(this.serviceTemplates),
      invoices: cloneData(this.invoices),
      stockMovements: cloneData(this.stockMovements),
    };
  }

  private async pushLowStockNotificationIfNeeded(
    item: InventoryItem,
    client: PoolClient
  ): Promise<FleetNotification | null> {
    if (!item.isActive || item.quantityOnHand >= item.minimumStock) {
      return null;
    }

    const existing = await client.query(
      `SELECT id
     FROM notifications
     WHERE type = 'low_stock'
       AND inventory_item_id = $1
       AND dismissed = false
     LIMIT 1`,
      [item.id]
    );

    if (existing.rows.length > 0) return null;

    const statusLabel = item.quantityOnHand <= 0 ? 'Out of Stock' : 'Low Stock';

    const alert: FleetNotification = {
      id: `alert-low-${item.id}-${Date.now()}`,
      type: 'low_stock',
      title: `${statusLabel}: ${item.partName}`,
      message: `${item.partName} (${item.sku}) has ${item.quantityOnHand} ${item.unit} left (Min: ${item.minimumStock} ${item.unit}). Primary supplier: ${item.supplierName}.`,
      workshop: this.garageConfig.garageName,
      inventoryItemId: item.id,
      timeAgo: 'Just now',
      timestamp: new Date().toISOString(),
      dismissed: false,
    };

    await client.query(
      `INSERT INTO notifications (
      id, type, title, message, workshop,
      booking_ref, inventory_item_id, time_ago,
      "timestamp", dismissed
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        alert.id,
        alert.type,
        alert.title,
        alert.message,
        alert.workshop,
        null,
        alert.inventoryItemId,
        alert.timeAgo,
        alert.timestamp,
        alert.dismissed,
      ]
    );

    return alert;
  }

  async updateGarageConfig(updates: Partial<GarageConfig>): Promise<GarageConfig> {
    const updated: GarageConfig = {
      ...this.garageConfig,
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    const result = await pool.query(
      `UPDATE garage_config
     SET garage_name = $1,
         tagline = $2,
         address = $3,
         phone = $4,
         email = $5,
         gst_number = $6,
         tax_enabled = $7,
         tax_rate_percent = $8,
         currency_symbol = $9,
         invoice_prefix = $10,
         next_invoice_sequence = $11,
         updated_at = NOW()
     WHERE id = $12
     RETURNING *`,
      [
        updated.garageName,
        updated.tagline,
        updated.address,
        updated.phone,
        updated.email,
        updated.gstNumber,
        updated.taxEnabled,
        updated.taxRatePercent,
        updated.currencySymbol,
        updated.invoicePrefix,
        updated.nextInvoiceSequence,
        updated.id || 'default-garage',
      ]
    );

    if (result.rows.length === 0) {
      throw new Error('Garage configuration not found in PostgreSQL.');
    }

    this.garageConfig = mapDatabaseRows<GarageConfig>(result.rows)[0];

    return cloneData(this.garageConfig);
  }

  // ==========================================================
  // SUPPLIERS
  // ==========================================================
  async addSupplier(
    data: Omit<Supplier, 'id' | 'createdAt' | 'isActive'>
  ): Promise<Supplier> {
    const newSup: Supplier = {
      ...data,
      id: `sup-${Date.now()}`,
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    const result = await pool.query(
      `INSERT INTO suppliers (
        id, name, contact_person, mobile, email, address, is_active, created_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *`,
      [
        newSup.id,
        newSup.name,
        newSup.contactPerson,
        newSup.mobile,
        newSup.email,
        newSup.address,
        newSup.isActive,
        newSup.createdAt,
      ]
    );

    const savedSupplier = mapDatabaseRows<Supplier>(result.rows)[0];
    this.suppliers = [
      savedSupplier,
      ...this.suppliers.filter((supplier) => supplier.id !== savedSupplier.id),
    ];

    return cloneData(savedSupplier);
  }

  async updateSupplier(
    id: string,
    updates: Partial<Supplier>
  ): Promise<{ success: boolean; error?: string; supplier?: Supplier }> {
    const existing = this.suppliers.find((supplier) => supplier.id === id);

    if (!existing) {
      return { success: false, error: 'Supplier not found.' };
    }

    const updated: Supplier = {
      ...existing,
      ...updates,
      id: existing.id,
      createdAt: existing.createdAt,
    };

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const result = await client.query(
        `UPDATE suppliers
         SET name = $2,
             contact_person = $3,
             mobile = $4,
             email = $5,
             address = $6,
             is_active = $7
         WHERE id = $1
         RETURNING *`,
        [
          id,
          updated.name,
          updated.contactPerson,
          updated.mobile,
          updated.email,
          updated.address,
          updated.isActive,
        ]
      );

      if (result.rows.length === 0) {
        await client.query('ROLLBACK');
        return { success: false, error: 'Supplier not found.' };
      }

      // Keep the supplier name in linked inventory records synchronized.
      if (updates.name) {
        await client.query(
          `UPDATE inventory_items
           SET supplier_name = $2
           WHERE supplier_id = $1`,
          [id, updated.name]
        );
      }

      await client.query('COMMIT');

      const savedSupplier = mapDatabaseRows<Supplier>(result.rows)[0];

      this.suppliers = this.suppliers.map((supplier) =>
        supplier.id === id ? savedSupplier : supplier
      );

      if (updates.name) {
        this.inventory = this.inventory.map((item) =>
          item.supplierId === id
            ? { ...item, supplierName: savedSupplier.name }
            : item
        );
      }

      return { success: true, supplier: cloneData(savedSupplier) };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // ==========================================================
  // INVENTORY & STOCK MOVEMENTS
  // ==========================================================
  async addInventoryItem(data: {
    partName: string;
    sku: string;
    category: string;
    description: string;
    unit: string;
    initialQuantity: number;
    minimumStock: number;
    purchaseCost: number;
    sellingPrice: number;
    storageLocation: string;
    supplierName: string;
    supplierContactPerson?: string;
    supplierMobile: string;
    supplierEmail: string;
    supplierAddress: string;
  }): Promise<{ success: boolean; error?: string; item?: InventoryItem }> {
    const cleanSku = (data.sku || '').trim().toUpperCase();

    if (!cleanSku) {
      return { success: false, error: 'SKU / Part Number is required.' };
    }

    if (!(data.partName || '').trim()) {
      return { success: false, error: 'Part Name is required.' };
    }

    const cleanSupName = (data.supplierName || '').trim();

    if (!cleanSupName) {
      return { success: false, error: 'Supplier name is required.' };
    }

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const duplicate = await client.query(
        `SELECT id FROM inventory_items
       WHERE UPPER(sku) = $1
       LIMIT 1`,
        [cleanSku]
      );

      if (duplicate.rows.length > 0) {
        await client.query('ROLLBACK');
        return {
          success: false,
          error: `SKU "${cleanSku}" already exists in inventory.`,
        };
      }

      const supplierResult = await client.query(
        `SELECT * FROM suppliers
       WHERE LOWER(name) = LOWER($1)
       ORDER BY created_at ASC
       LIMIT 1
       FOR UPDATE`,
        [cleanSupName]
      );

      let supplierObj: Supplier;

      if (supplierResult.rows.length === 0) {
        supplierObj = {
          id: `sup-${Date.now()}`,
          name: cleanSupName,
          contactPerson: data.supplierContactPerson?.trim() || cleanSupName,
          mobile: (data.supplierMobile || '').trim() || '-',
          email: (data.supplierEmail || '').trim() || '-',
          address: (data.supplierAddress || '').trim() || '-',
          isActive: true,
          createdAt: new Date().toISOString(),
        };

        await client.query(
          `INSERT INTO suppliers (
          id, name, contact_person, mobile,
          email, address, is_active, created_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            supplierObj.id,
            supplierObj.name,
            supplierObj.contactPerson,
            supplierObj.mobile,
            supplierObj.email,
            supplierObj.address,
            supplierObj.isActive,
            supplierObj.createdAt,
          ]
        );
      } else {
        supplierObj = mapDatabaseRows<Supplier>(supplierResult.rows)[0];

        if (data.supplierMobile || data.supplierEmail || data.supplierAddress) {
          supplierObj = {
            ...supplierObj,
            mobile: (data.supplierMobile || '').trim() || supplierObj.mobile,
            email: (data.supplierEmail || '').trim() || supplierObj.email,
            address: (data.supplierAddress || '').trim() || supplierObj.address,
          };

          await client.query(
            `UPDATE suppliers
           SET mobile = $1, email = $2, address = $3
           WHERE id = $4`,
            [
              supplierObj.mobile,
              supplierObj.email,
              supplierObj.address,
              supplierObj.id,
            ]
          );
        }
      }

      const initQty = Math.max(0, roundQty(data.initialQuantity));
      const minStock = Math.max(0, roundQty(data.minimumStock));

      const newItem: InventoryItem = {
        id: `inv-${Date.now()}`,
        partName: data.partName.trim(),
        sku: cleanSku,
        category: (data.category || '').trim() || 'General',
        description: (data.description || '').trim(),
        unit: (data.unit || '').trim() || 'Pieces',
        quantityOnHand: initQty,
        minimumStock: minStock,
        storageLocation: (data.storageLocation || '').trim() || 'UNASSIGNED',
        purchaseCost: Math.max(0, roundMoney(data.purchaseCost)),
        sellingPrice: Math.max(0, roundMoney(data.sellingPrice)),
        supplierId: supplierObj.id,
        supplierName: supplierObj.name,
        isActive: true,
        updatedAt: new Date().toISOString(),
      };

      const itemResult = await client.query(
        `INSERT INTO inventory_items (
        id, part_name, sku, category, description, unit,
        quantity_on_hand, minimum_stock, storage_location,
        purchase_cost, selling_price, supplier_id,
        supplier_name, is_active, updated_at
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9,
        $10, $11, $12, $13, $14, $15
      )
      RETURNING *`,
        [
          newItem.id,
          newItem.partName,
          newItem.sku,
          newItem.category,
          newItem.description,
          newItem.unit,
          newItem.quantityOnHand,
          newItem.minimumStock,
          newItem.storageLocation,
          newItem.purchaseCost,
          newItem.sellingPrice,
          newItem.supplierId,
          newItem.supplierName,
          newItem.isActive,
          newItem.updatedAt,
        ]
      );

      const savedItem = mapDatabaseRows<InventoryItem>(itemResult.rows)[0];

      let txn: StockMovement | null = null;

      if (initQty > 0) {
        txn = {
          id: `txn-${Date.now()}`,
          transactionCode: `TXN-${Date.now()}`,
          inventoryItemId: savedItem.id,
          partName: savedItem.partName,
          sku: savedItem.sku,
          unit: savedItem.unit,
          transactionType: 'stock_in',
          previousQuantity: 0,
          quantityDelta: initQty,
          updatedQuantity: initQty,
          supplierId: supplierObj.id,
          supplierName: supplierObj.name,
          timestamp: new Date().toISOString(),
          performedBy: 'Garage Manager',
          remarks: 'Initial stock added during part catalogue registration',
        };

        await client.query(
          `INSERT INTO stock_movements (
          id, transaction_code, inventory_item_id,
          part_name, sku, unit, transaction_type,
          previous_quantity, quantity_delta, updated_quantity,
          supplier_id, supplier_name, "timestamp",
          performed_by, remarks
        )
        VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12, $13, $14, $15
        )`,
          [
            txn.id,
            txn.transactionCode,
            txn.inventoryItemId,
            txn.partName,
            txn.sku,
            txn.unit,
            txn.transactionType,
            txn.previousQuantity,
            txn.quantityDelta,
            txn.updatedQuantity,
            txn.supplierId,
            txn.supplierName,
            txn.timestamp,
            txn.performedBy,
            txn.remarks,
          ]
        );
      }

      const alert = await this.pushLowStockNotificationIfNeeded(savedItem, client);

      await client.query('COMMIT');

      this.inventory = [savedItem, ...this.inventory];

      const existingSupplierIndex = this.suppliers.findIndex(
        (s) => s.id === supplierObj.id
      );

      if (existingSupplierIndex >= 0) {
        this.suppliers = this.suppliers.map(
          (s) => s.id === supplierObj.id ? supplierObj : s
        );
      } else {
        this.suppliers = [supplierObj, ...this.suppliers];
      }

      if (txn) {
        this.stockMovements = [txn, ...this.stockMovements];
      }

      if (alert) {
        this.notifications = [alert, ...this.notifications];
      }

      return { success: true, item: cloneData(savedItem) };
    } catch (error: any) {
      await client.query('ROLLBACK');

      if (error.code === '23505') {
        return {
          success: false,
          error: `SKU "${cleanSku}" already exists in inventory.`,
        };
      }

      throw error;
    } finally {
      client.release();
    }
  }

  async updateInventoryItem(
    id: string,
    updates: {
      partName?: string;
      sku?: string;
      category?: string;
      description?: string;
      unit?: string;
      minimumStock?: number;
      purchaseCost?: number;
      sellingPrice?: number;
      storageLocation?: string;
      supplierId?: string;
      supplierName?: string;
    }
  ): Promise<{ success: boolean; error?: string; item?: InventoryItem }> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const existingResult = await client.query(
        `SELECT * FROM inventory_items WHERE id = $1 FOR UPDATE`,
        [id]
      );

      if (existingResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return { success: false, error: 'Inventory item not found.' };
      }

      const existing = mapDatabaseRows<InventoryItem>(existingResult.rows)[0];

      const cleanUpdates = { ...updates };

      if (cleanUpdates.sku !== undefined) {
        const cleanSku = cleanUpdates.sku.trim().toUpperCase();

        if (!cleanSku) {
          await client.query('ROLLBACK');
          return { success: false, error: 'SKU / Part Number is required.' };
        }

        const duplicate = await client.query(
          `SELECT id FROM inventory_items
         WHERE UPPER(sku) = $1 AND id <> $2
         LIMIT 1`,
          [cleanSku, id]
        );

        if (duplicate.rows.length > 0) {
          await client.query('ROLLBACK');
          return {
            success: false,
            error: `SKU "${cleanSku}" is already assigned to another part.`,
          };
        }

        cleanUpdates.sku = cleanSku;
      }

      const updatedItem: InventoryItem = {
        ...existing,
        ...cleanUpdates,
        minimumStock:
          cleanUpdates.minimumStock !== undefined
            ? Math.max(0, roundQty(cleanUpdates.minimumStock))
            : existing.minimumStock,
        purchaseCost:
          cleanUpdates.purchaseCost !== undefined
            ? Math.max(0, roundMoney(cleanUpdates.purchaseCost))
            : existing.purchaseCost,
        sellingPrice:
          cleanUpdates.sellingPrice !== undefined
            ? Math.max(0, roundMoney(cleanUpdates.sellingPrice))
            : existing.sellingPrice,
        updatedAt: new Date().toISOString(),
      };

      const updateResult = await client.query(
        `UPDATE inventory_items
       SET part_name = $1,
           sku = $2,
           category = $3,
           description = $4,
           unit = $5,
           minimum_stock = $6,
           purchase_cost = $7,
           selling_price = $8,
           storage_location = $9,
           supplier_id = $10,
           supplier_name = $11,
           updated_at = NOW()
       WHERE id = $12
       RETURNING *`,
        [
          updatedItem.partName,
          updatedItem.sku,
          updatedItem.category,
          updatedItem.description,
          updatedItem.unit,
          updatedItem.minimumStock,
          updatedItem.purchaseCost,
          updatedItem.sellingPrice,
          updatedItem.storageLocation,
          updatedItem.supplierId || null,
          updatedItem.supplierName,
          id,
        ]
      );

      const savedItem = mapDatabaseRows<InventoryItem>(updateResult.rows)[0];

      const alert = await this.pushLowStockNotificationIfNeeded(savedItem, client);

      await client.query('COMMIT');

      this.inventory = this.inventory.map(
        (item) => item.id === id ? savedItem : item
      );

      if (alert) {
        this.notifications = [alert, ...this.notifications];
      }

      return { success: true, item: cloneData(savedItem) };
    } catch (error: any) {
      await client.query('ROLLBACK');

      if (error.code === '23505') {
        return {
          success: false,
          error: `SKU "${updates.sku || ''}" is already assigned to another part.`,
        };
      }

      throw error;
    } finally {
      client.release();
    }
  }

  async toggleInventoryItemActive(
    id: string
  ): Promise<{ success: boolean; item?: InventoryItem }> {
    const result = await pool.query(
      `UPDATE inventory_items
     SET is_active = NOT is_active,
         updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
      [id]
    );

    if (result.rows.length === 0) {
      return { success: false };
    }

    const updated = mapDatabaseRows<InventoryItem>(result.rows)[0];

    this.inventory = this.inventory.map(
      (item) => item.id === id ? updated : item
    );

    return { success: true, item: cloneData(updated) };
  }

  async adjustInventoryStock(params: {
    inventoryItemId: string;
    transactionType: Extract<StockMovementType, 'stock_in' | 'manual_adjustment' | 'purchase_return'>;
    mode: 'delta' | 'set';
    value: number;
    remarks: string;
    performedBy?: string;
  }): Promise<{
    success: boolean;
    error?: string;
    item?: InventoryItem;
    movement?: StockMovement;
  }> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const itemResult = await client.query(
        `SELECT * FROM inventory_items
       WHERE id = $1
       FOR UPDATE`,
        [params.inventoryItemId]
      );

      if (itemResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return { success: false, error: 'Inventory item not found.' };
      }

      const item = mapDatabaseRows<InventoryItem>(itemResult.rows)[0];

      const val = roundQty(params.value);
      const prevQty = roundQty(item.quantityOnHand);
      let nextQty = prevQty;
      let delta = 0;

      if (params.mode === 'set') {
        if (val < 0) {
          await client.query('ROLLBACK');
          return { success: false, error: 'Stock quantity cannot be negative.' };
        }

        nextQty = val;
        delta = roundQty(nextQty - prevQty);
      } else {
        if (params.transactionType === 'purchase_return') {
          delta = -Math.abs(val);
        } else if (params.transactionType === 'stock_in') {
          delta = Math.abs(val);
        } else {
          delta = val;
        }

        nextQty = roundQty(prevQty + delta);
      }

      if (nextQty < 0) {
        await client.query('ROLLBACK');
        return {
          success: false,
          error: `Insufficient quantity on hand (${prevQty} ${item.unit}). Resulting stock cannot be negative.`,
        };
      }

      if (delta === 0) {
        await client.query('ROLLBACK');
        return { success: false, error: 'Quantity adjustment cannot be zero.' };
      }

      const updateResult = await client.query(
        `UPDATE inventory_items
       SET quantity_on_hand = $1,
           updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
        [nextQty, item.id]
      );

      const updatedItem = mapDatabaseRows<InventoryItem>(updateResult.rows)[0];

      const txn: StockMovement = {
        id: `txn-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        transactionCode: `TXN-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        inventoryItemId: item.id,
        partName: item.partName,
        sku: item.sku,
        unit: item.unit,
        transactionType: params.transactionType,
        previousQuantity: prevQty,
        quantityDelta: delta,
        updatedQuantity: nextQty,
        supplierId:
          params.transactionType === 'stock_in' || params.transactionType === 'purchase_return'
            ? item.supplierId
            : undefined,
        supplierName:
          params.transactionType === 'stock_in' || params.transactionType === 'purchase_return'
            ? item.supplierName
            : undefined,
        timestamp: new Date().toISOString(),
        performedBy: params.performedBy || 'Garage Manager',
        remarks: (params.remarks || '').trim() || 'Stock updated',
      };

      await client.query(
        `INSERT INTO stock_movements (
        id, transaction_code, inventory_item_id,
        part_name, sku, unit, transaction_type,
        previous_quantity, quantity_delta, updated_quantity,
        supplier_id, supplier_name, "timestamp",
        performed_by, remarks
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7,
        $8, $9, $10, $11, $12, $13, $14, $15
      )`,
        [
          txn.id,
          txn.transactionCode,
          txn.inventoryItemId,
          txn.partName,
          txn.sku,
          txn.unit,
          txn.transactionType,
          txn.previousQuantity,
          txn.quantityDelta,
          txn.updatedQuantity,
          txn.supplierId || null,
          txn.supplierName || null,
          txn.timestamp,
          txn.performedBy,
          txn.remarks,
        ]
      );

      const alert = nextQty < item.minimumStock
        ? await this.pushLowStockNotificationIfNeeded(updatedItem, client)
        : null;

      await client.query('COMMIT');

      this.inventory = this.inventory.map(
        (existing) => existing.id === item.id ? updatedItem : existing
      );

      this.stockMovements = [txn, ...this.stockMovements];

      if (alert) {
        this.notifications = [alert, ...this.notifications];
      }

      return {
        success: true,
        item: cloneData(updatedItem),
        movement: cloneData(txn),
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // ==========================================================
  // SERVICE TEMPLATES
  // ==========================================================

  async createServiceTemplate(
    tpl: Omit<ServiceTemplate, 'id' | 'isCustom'>
  ): Promise<ServiceTemplate> {
    const client = await pool.connect();

    const newTpl: ServiceTemplate = {
      ...tpl,
      id: `tpl-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
      isCustom: true,
    };

    try {
      await client.query('BEGIN');

      await client.query(
        `INSERT INTO service_templates (
          id, name, description, default_labour_charge, is_custom
        ) VALUES ($1, $2, $3, $4, $5)`,
        [
          newTpl.id,
          newTpl.name,
          newTpl.description,
          newTpl.defaultLabourCharge,
          newTpl.isCustom,
        ]
      );

      for (const material of newTpl.materials) {
        await client.query(
          `INSERT INTO service_template_materials (
            id, template_id, inventory_item_id,
            part_name, sku, unit, default_quantity
          ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            material.id,
            newTpl.id,
            material.inventoryItemId,
            material.partName,
            material.sku,
            material.unit,
            material.defaultQuantity,
          ]
        );
      }

      await client.query('COMMIT');

      this.serviceTemplates = [...this.serviceTemplates, newTpl];

      return cloneData(newTpl);
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }



  async updateServiceTemplate(
    id: string,
    updates: Partial<ServiceTemplate>
  ): Promise<ServiceTemplate | null> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const templateResult = await client.query(
        `SELECT * FROM service_templates
         WHERE id = $1
         FOR UPDATE`,
        [id]
      );

      if (templateResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return null;
      }

      const existingRow = mapDatabaseRows<Omit<ServiceTemplate, 'materials'>>(
        templateResult.rows
      )[0];

      const materialResult = await client.query(
        `SELECT * FROM service_template_materials
         WHERE template_id = $1
         ORDER BY id`,
        [id]
      );

      const existing: ServiceTemplate = {
        ...existingRow,
        materials: mapDatabaseRows<ServiceTemplateMaterial>(
          materialResult.rows
        ),
      };

      const updated: ServiceTemplate = {
        ...existing,
        ...updates,
        id: existing.id,
        materials: updates.materials ?? existing.materials,
      };

      await client.query(
        `UPDATE service_templates
         SET name = $2,
             description = $3,
             default_labour_charge = $4,
             is_custom = $5
         WHERE id = $1`,
        [
          id,
          updated.name,
          updated.description,
          updated.defaultLabourCharge,
          updated.isCustom,
        ]
      );

      // Replace materials only when the request supplies them.
      if (updates.materials !== undefined) {
        await client.query(
          'DELETE FROM service_template_materials WHERE template_id = $1',
          [id]
        );

        for (const material of updated.materials) {
          await client.query(
            `INSERT INTO service_template_materials (
              id, template_id, inventory_item_id,
              part_name, sku, unit, default_quantity
            ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              material.id,
              id,
              material.inventoryItemId,
              material.partName,
              material.sku,
              material.unit,
              material.defaultQuantity,
            ]
          );
        }
      }

      await client.query('COMMIT');

      this.serviceTemplates = this.serviceTemplates.map((template) =>
        template.id === id ? updated : template
      );

      return cloneData(updated);
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }


  // ==========================================================
  // VEHICLES
  // ==========================================================
  async registerVehicle(data: {
    registrationNumber: string;
    category: VehicleCategory;
    manufacturer: string;
    model: string;
    manufacturingYear: number;
    odometer: number;
    engineRunningHours: number;
    equipmentGroup: string;
    maintenancePlan: string;
    nextServiceDate: string;
    customerName?: string;
    customerPhone?: string;
    customerEmail?: string;
    notes?: string;
  }): Promise<{ success: boolean; error?: string; vehicleId?: string; vehicle?: Vehicle }> {
    const trimmedReg = (data.registrationNumber || '').trim().toUpperCase();

    if (!trimmedReg) {
      return { success: false, error: 'Registration number is required.' };
    }

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const duplicate = await client.query(
        `SELECT id FROM vehicles
         WHERE UPPER(registration_number) = $1
         LIMIT 1`,
        [trimmedReg]
      );

      if (duplicate.rows.length > 0) {
        await client.query('ROLLBACK');
        return {
          success: false,
          error: `Vehicle with registration ${trimmedReg} is already registered in the fleet.`,
        };
      }

      const meta = VEHICLE_CATEGORY_META[data.category] || VEHICLE_CATEGORY_META.container_truck;
      const timestamp = Date.now();
      const newVehId = `veh-${timestamp}-${Math.floor(Math.random() * 100000)}`;
      const now = new Date().toISOString();

      const newVehicle: Vehicle = {
        id: newVehId,
        registrationNumber: trimmedReg,
        manufacturer: data.manufacturer || 'Scania',
        model: data.model || 'R 500 A6x2NA',
        manufacturingYear: data.manufacturingYear || 2024,
        category: data.category,
        categoryLabel: meta.label,
        imagePath: meta.imagePath,
        odometer: data.odometer || 0,
        engineRunningHours: data.engineRunningHours || 0,
        equipmentGroup: data.equipmentGroup || 'Heavy Haulage',
        maintenancePlan: data.maintenancePlan || 'Flexible Maintenance, M inspection',
        nextServiceDate: data.nextServiceDate || '15-11-2026',
        assignedGarage: this.garageConfig.garageName,
        customerName: data.customerName?.trim() || 'Commercial Fleet Account',
        customerPhone: data.customerPhone?.trim() || '-',
        customerEmail: data.customerEmail?.trim() || '',
        otherServiceActivities: '-',
        notes: data.notes || '',
        telemetryLocation: {
          lat: 12.82 + (Math.random() - 0.5) * 0.28,
          lng: 77.65 + (Math.random() - 0.5) * 0.32,
          hubName: 'Industrial Logistics Yard — Newly Registered',
          corridor: data.equipmentGroup || 'Heavy Haulage Corridor',
          speedKmh: 0,
          headingDeg: 90,
          gpsStatus: 'Yard / Idle',
          routeSummary: `Assigned to ${this.garageConfig.garageName}`,
          lastUpdated: now,
        },
        maintenanceChecklist: [
          {
            id: `m-init-${timestamp}`,
            name: 'Factory Pre-Delivery Inspection & Flexible Maintenance',
            status: 'ok',
            dueDate: data.nextServiceDate || '15-11-2026',
            required: true,
          },
        ],
        repairChecklist: [],
        serviceHistory: [],
      };

      await client.query(
        `INSERT INTO vehicles (
          id, registration_number, manufacturer, model,
          manufacturing_year, equipment_group, category, category_label,
          image_path, odometer, engine_running_hours, maintenance_plan,
          next_service_date, assigned_garage, customer_name, customer_phone,
          customer_email, other_service_activities, notes, telemetry_location,
          maintenance_checklist, repair_checklist, service_history
        )
        VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
          $13, $14, $15, $16, $17, $18, $19, $20::jsonb,
          $21::jsonb, $22::jsonb, $23::jsonb
        )`,
        [
          newVehicle.id,
          newVehicle.registrationNumber,
          newVehicle.manufacturer,
          newVehicle.model,
          newVehicle.manufacturingYear,
          newVehicle.equipmentGroup,
          newVehicle.category,
          newVehicle.categoryLabel,
          newVehicle.imagePath,
          newVehicle.odometer,
          newVehicle.engineRunningHours,
          newVehicle.maintenancePlan,
          newVehicle.nextServiceDate,
          newVehicle.assignedGarage,
          newVehicle.customerName,
          newVehicle.customerPhone,
          newVehicle.customerEmail,
          newVehicle.otherServiceActivities,
          newVehicle.notes,
          JSON.stringify(newVehicle.telemetryLocation),
          JSON.stringify(newVehicle.maintenanceChecklist),
          JSON.stringify(newVehicle.repairChecklist),
          JSON.stringify(newVehicle.serviceHistory),
        ]
      );

      const newAlert: FleetNotification = {
        id: `alert-${timestamp}-${Math.floor(Math.random() * 100000)}`,
        type: 'confirmed',
        title: 'Confirmed booking',
        message: `Commercial vehicle ${trimmedReg} (${meta.label}) registered into ${this.garageConfig.garageName}. Ready for service planning.`,
        workshop: this.garageConfig.garageName,
        timeAgo: 'Just now',
        timestamp: now,
        dismissed: false,
      };

      await client.query(
        `INSERT INTO notifications (
          id, type, title, message, workshop,
          booking_ref, inventory_item_id, time_ago,
          "timestamp", dismissed
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          newAlert.id,
          newAlert.type,
          newAlert.title,
          newAlert.message,
          newAlert.workshop,
          null,
          null,
          newAlert.timeAgo,
          newAlert.timestamp,
          newAlert.dismissed,
        ]
      );

      await client.query('COMMIT');

      this.vehicles = [newVehicle, ...this.vehicles];
      this.notifications = [newAlert, ...this.notifications];

      return {
        success: true,
        vehicleId: newVehId,
        vehicle: cloneData(newVehicle),
      };
    } catch (error: any) {
      await client.query('ROLLBACK').catch(() => undefined);

      if (error.code === '23505') {
        return {
          success: false,
          error: `Vehicle with registration ${trimmedReg} is already registered in the fleet.`,
        };
      }

      console.error('[FleetService] Vehicle registration failed:', error.message);
      return { success: false, error: 'Unable to register vehicle. Please try again.' };
    } finally {
      client.release();
    }
  }

  async addUnplannedActivity(
    vehicleId: string,
    name: string
  ): Promise<MaintenanceItem | null> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const result = await client.query(
        `SELECT * FROM vehicles WHERE id = $1 FOR UPDATE`,
        [vehicleId]
      );

      if (result.rows.length === 0) {
        await client.query('ROLLBACK');
        return null;
      }

      const veh = mapDatabaseRows<Vehicle>(result.rows)[0];

      const newItem: MaintenanceItem = {
        id: `m-unplanned-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
        name: name.trim(),
        status: 'due',
        dueDate: 'Scheduled Next Bay',
        required: false,
      };

      const updated: Vehicle = {
        ...veh,
        maintenanceChecklist: [...(veh.maintenanceChecklist || []), newItem],
      };

      const updateResult = await client.query(
        `UPDATE vehicles
         SET maintenance_checklist = $2::jsonb
         WHERE id = $1
         RETURNING *`,
        [vehicleId, JSON.stringify(updated.maintenanceChecklist)]
      );

      const savedVehicle = mapDatabaseRows<Vehicle>(updateResult.rows)[0];

      await client.query('COMMIT');

      this.vehicles = this.vehicles.map((v) =>
        v.id === vehicleId ? savedVehicle : v
      );

      return cloneData(newItem);
    } catch (error: any) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[FleetService] Adding maintenance activity failed:', error.message);
      throw error;
    } finally {
      client.release();
    }
  }

  async addUnplannedRepair(
    vehicleId: string,
    issue: string,
    severity: 'major' | 'minor' | 'critical'
  ): Promise<RepairItem | null> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const result = await client.query(
        `SELECT * FROM vehicles WHERE id = $1 FOR UPDATE`,
        [vehicleId]
      );

      if (result.rows.length === 0) {
        await client.query('ROLLBACK');
        return null;
      }

      const veh = mapDatabaseRows<Vehicle>(result.rows)[0];
      const now = new Date();

      const newItem: RepairItem = {
        id: `r-unplanned-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
        issue: issue.trim(),
        severity,
        reportedDate: now.toLocaleDateString('en-GB'),
        reportedTime: now.toTimeString().slice(0, 5),
        resolved: false,
      };

      const updated: Vehicle = {
        ...veh,
        repairChecklist: [...(veh.repairChecklist || []), newItem],
      };

      const updateResult = await client.query(
        `UPDATE vehicles
         SET repair_checklist = $2::jsonb
         WHERE id = $1
         RETURNING *`,
        [vehicleId, JSON.stringify(updated.repairChecklist)]
      );

      const savedVehicle = mapDatabaseRows<Vehicle>(updateResult.rows)[0];

      await client.query('COMMIT');

      this.vehicles = this.vehicles.map((v) =>
        v.id === vehicleId ? savedVehicle : v
      );

      return cloneData(newItem);
    } catch (error: any) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[FleetService] Adding unplanned repair failed:', error.message);
      throw error;
    } finally {
      client.release();
    }
  }

  // ==========================================================
  // BOOKINGS & WORKFLOW
  // ==========================================================
  validateBookingConflict(
    vehicleId: string,
    date: string,
    startTime: string,
    endTime: string,
    ignoreBookingId?: string
  ): string | null {
    const conflicts = this.bookings.filter((b) => {
      if (b.id === ignoreBookingId) return false;
      if (b.vehicleId !== vehicleId) return false;
      if (b.date !== date) return false;
      return startTime < b.endTime && endTime > b.startTime;
    });

    if (conflicts.length > 0) {
      const c = conflicts[0];
      return `Conflict: Vehicle ${c.vehicleReg} already has a scheduled service (${c.startTime} - ${c.endTime}) on ${date}.`;
    }
    return null;
  }


  async createBooking(
    newBookingData: Omit<
      ServiceBooking,
      | 'id'
      | 'bookingRef'
      | 'actualMaterials'
      | 'additionalMaterials'
      | 'additionalServiceCharges'
      | 'discountAmount'
    > & {
      estimatedMaterials?: JobEstimatedMaterialLine[];
      labourCharges?: number;
    }
  ): Promise<{ success: boolean; error?: string; booking?: ServiceBooking }> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Lock the vehicle so simultaneous bookings cannot bypass conflict checks.
      const vehicleResult = await client.query(
        `SELECT * FROM vehicles WHERE id = $1 FOR UPDATE`,
        [newBookingData.vehicleId]
      );

      if (vehicleResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return { success: false, error: 'Selected vehicle was not found.' };
      }

      const veh = mapDatabaseRows<Vehicle>(vehicleResult.rows)[0];

      // Check overlapping bookings directly in PostgreSQL.
      const conflictResult = await client.query(
        `SELECT vehicle_reg, start_time, end_time
         FROM service_bookings
         WHERE vehicle_id = $1
           AND date = $2
           AND start_time < $4
           AND end_time > $3
         LIMIT 1`,
        [
          newBookingData.vehicleId,
          newBookingData.date,
          newBookingData.startTime,
          newBookingData.endTime,
        ]
      );

      if (conflictResult.rows.length > 0) {
        const conflict = conflictResult.rows[0];
        await client.query('ROLLBACK');

        return {
          success: false,
          error: `Conflict: Vehicle ${conflict.vehicle_reg} already has a scheduled service (${conflict.start_time} - ${conflict.end_time}) on ${newBookingData.date}.`,
        };
      }

      const timestamp = Date.now();
      const id = `bk-${timestamp}-${Math.floor(Math.random() * 100000)}`;
      const bookingRef = String(Math.floor(2178700 + Math.random() * 900));

      const estimatedList = newBookingData.estimatedMaterials || [];

      const actualList: JobActualMaterialLine[] = estimatedList.map((em, idx) => ({
        id: `act-${timestamp}-${idx}`,
        inventoryItemId: em.inventoryItemId,
        partName: em.partName,
        sku: em.sku,
        unit: em.unit,
        estimatedQuantity: em.estimatedQuantity,
        actualQuantity: em.estimatedQuantity,
        unitPrice: em.unitPrice,
      }));

      const newBooking: ServiceBooking = {
        ...newBookingData,
        id,
        bookingRef,
        workshopLocation: this.garageConfig.garageName,
        workflowColumn: 'preliminary_bookings',
        calendarStatus: 'preliminary',
        badgeType: 'pending',
        badgeDateStr: `${newBookingData.date}, ${newBookingData.startTime}`,
        customerName: newBookingData.customerName || veh.customerName || 'Fleet Client',
        customerPhone: newBookingData.customerPhone || veh.customerPhone || '-',
        customerEmail: newBookingData.customerEmail || veh.customerEmail || '',
        estimatedMaterials: estimatedList,
        actualMaterials: actualList,
        additionalMaterials: [],
        labourCharges: newBookingData.labourCharges ?? 1800,
        additionalServiceCharges: 0,
        discountAmount: 0,
        invoiceStatus: 'none',
      };

      await client.query(
        `INSERT INTO service_bookings (
          id, booking_ref, vehicle_id, vehicle_reg,
          vehicle_category, vehicle_model, equipment_group,
          title, service_type, service_activities, workshop_location,
          workflow_column, calendar_status, date, start_time, end_time,
          badge_type, badge_date_str, is_priority, notes,
          customer_name, customer_phone, customer_email,
          estimated_materials, actual_materials, additional_materials,
          labour_charges, additional_service_charges, discount_amount,
          work_performed_description, invoice_id, invoice_number, invoice_status
        )
        VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15, $16, $17, $18, $19,
          $20, $21, $22, $23, $24::jsonb, $25::jsonb,
          $26::jsonb, $27, $28, $29, $30, $31, $32, $33
        )`,
        [
          newBooking.id,
          newBooking.bookingRef,
          newBooking.vehicleId,
          newBooking.vehicleReg,
          newBooking.vehicleCategory,
          newBooking.vehicleModel,
          newBooking.equipmentGroup,
          newBooking.title,
          newBooking.serviceType,
          newBooking.serviceActivities,
          newBooking.workshopLocation,
          newBooking.workflowColumn,
          newBooking.calendarStatus,
          newBooking.date,
          newBooking.startTime,
          newBooking.endTime,
          newBooking.badgeType,
          newBooking.badgeDateStr,
          newBooking.isPriority ?? false,
          newBooking.notes ?? null,
          newBooking.customerName,
          newBooking.customerPhone,
          newBooking.customerEmail,
          JSON.stringify(newBooking.estimatedMaterials),
          JSON.stringify(newBooking.actualMaterials),
          JSON.stringify(newBooking.additionalMaterials),
          newBooking.labourCharges,
          newBooking.additionalServiceCharges,
          newBooking.discountAmount,
          newBooking.workPerformedDescription ?? null,
          newBooking.invoiceId ?? null,
          newBooking.invoiceNumber ?? null,
          newBooking.invoiceStatus,
        ]
      );

      const newAlert: FleetNotification = {
        id: `alert-${timestamp}-${Math.floor(Math.random() * 100000)}`,
        type: 'proposal',
        title: 'Proposal',
        message: `${this.garageConfig.garageName} logged ${newBooking.serviceType || 'service'} booking for ${newBooking.vehicleReg} on ${newBooking.date} at ${newBooking.startTime}. Moved to Preliminary Bookings.`,
        workshop: this.garageConfig.garageName,
        bookingRef,
        timeAgo: 'Just now',
        timestamp: new Date().toISOString(),
        dismissed: false,
      };

      await client.query(
        `INSERT INTO notifications (
          id, type, title, message, workshop,
          booking_ref, inventory_item_id, time_ago,
          "timestamp", dismissed
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          newAlert.id,
          newAlert.type,
          newAlert.title,
          newAlert.message,
          newAlert.workshop,
          newAlert.bookingRef,
          null,
          newAlert.timeAgo,
          newAlert.timestamp,
          newAlert.dismissed,
        ]
      );

      await client.query('COMMIT');

      this.bookings = [newBooking, ...this.bookings];
      this.notifications = [newAlert, ...this.notifications];

      return { success: true, booking: cloneData(newBooking) };
    } catch (error: any) {
      await client.query('ROLLBACK').catch(() => undefined);

      console.error('[FleetService] Booking creation failed:', error.message);

      if (error.code === '23505') {
        return {
          success: false,
          error: 'A booking with this reference already exists. Please try again.',
        };
      }

      return {
        success: false,
        error: 'Unable to create booking. Please try again.',
      };
    } finally {
      client.release();
    }
  }



  async updateBooking(
    updatedBooking: ServiceBooking
  ): Promise<{ success: boolean; error?: string; booking?: ServiceBooking }> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const existingResult = await client.query(
        `SELECT * FROM service_bookings
         WHERE id = $1
         FOR UPDATE`,
        [updatedBooking.id]
      );

      if (existingResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return { success: false, error: 'Booking not found.' };
      }

      const existing = mapDatabaseRows<ServiceBooking>(existingResult.rows)[0];

      // Check for another booking occupying the same vehicle and time slot.
      const conflictResult = await client.query(
        `SELECT id
         FROM service_bookings
         WHERE vehicle_id = $1
           AND date = $2
           AND start_time < $4
           AND end_time > $3
           AND id <> $5
         LIMIT 1`,
        [
          updatedBooking.vehicleId,
          updatedBooking.date,
          updatedBooking.startTime,
          updatedBooking.endTime,
          updatedBooking.id,
        ]
      );

      if (conflictResult.rows.length > 0) {
        await client.query('ROLLBACK');
        return {
          success: false,
          error: 'This vehicle already has a booking during the selected time slot.',
        };
      }

      await client.query(
        `UPDATE service_bookings SET
          booking_ref = $2,
          vehicle_id = $3,
          vehicle_reg = $4,
          vehicle_category = $5,
          vehicle_model = $6,
          equipment_group = $7,
          title = $8,
          service_type = $9,
          service_activities = $10,
          workshop_location = $11,
          workflow_column = $12,
          calendar_status = $13,
          date = $14,
          start_time = $15,
          end_time = $16,
          badge_type = $17,
          badge_date_str = $18,
          is_priority = $19,
          notes = $20,
          customer_name = $21,
          customer_phone = $22,
          customer_email = $23,
          estimated_materials = $24::jsonb,
          actual_materials = $25::jsonb,
          additional_materials = $26::jsonb,
          labour_charges = $27,
          additional_service_charges = $28,
          discount_amount = $29,
          work_performed_description = $30,
          invoice_id = $31,
          invoice_number = $32,
          invoice_status = $33
         WHERE id = $1`,
        [
          updatedBooking.id,
          updatedBooking.bookingRef,
          updatedBooking.vehicleId,
          updatedBooking.vehicleReg,
          updatedBooking.vehicleCategory,
          updatedBooking.vehicleModel,
          updatedBooking.equipmentGroup,
          updatedBooking.title,
          updatedBooking.serviceType,
          updatedBooking.serviceActivities,
          updatedBooking.workshopLocation,
          updatedBooking.workflowColumn,
          updatedBooking.calendarStatus,
          updatedBooking.date,
          updatedBooking.startTime,
          updatedBooking.endTime,
          updatedBooking.badgeType,
          updatedBooking.badgeDateStr,
          updatedBooking.isPriority ?? false,
          updatedBooking.notes ?? null,
          updatedBooking.customerName ?? null,
          updatedBooking.customerPhone ?? null,
          updatedBooking.customerEmail ?? null,
          JSON.stringify(updatedBooking.estimatedMaterials ?? []),
          JSON.stringify(updatedBooking.actualMaterials ?? []),
          JSON.stringify(updatedBooking.additionalMaterials ?? []),
          updatedBooking.labourCharges,
          updatedBooking.additionalServiceCharges,
          updatedBooking.discountAmount,
          updatedBooking.workPerformedDescription ?? null,
          updatedBooking.invoiceId ?? null,
          updatedBooking.invoiceNumber ?? null,
          updatedBooking.invoiceStatus ?? 'none',
        ]
      );

      let newAlert: FleetNotification | null = null;

      if (
        updatedBooking.calendarStatus === 'confirmed' &&
        existing.calendarStatus !== 'confirmed'
      ) {
        newAlert = {
          id: `alert-${Date.now()}`,
          type: 'confirmed',
          title: 'Confirmed booking',
          message: `Slot confirmed for ${updatedBooking.vehicleReg} (${updatedBooking.date} ${updatedBooking.startTime}-${updatedBooking.endTime}). Moved to Confirmed Bookings.`,
          workshop: this.garageConfig.garageName,
          bookingRef: updatedBooking.bookingRef,
          timeAgo: 'Just now',
          timestamp: new Date().toISOString(),
          dismissed: false,
        };

        await client.query(
          `INSERT INTO notifications (
            id, type, title, message, workshop,
            booking_ref, inventory_item_id, time_ago,
            "timestamp", dismissed
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            newAlert.id,
            newAlert.type,
            newAlert.title,
            newAlert.message,
            newAlert.workshop,
            newAlert.bookingRef,
            null,
            newAlert.timeAgo,
            newAlert.timestamp,
            newAlert.dismissed,
          ]
        );
      }

      await client.query('COMMIT');

      this.bookings = this.bookings.map((booking) =>
        booking.id === updatedBooking.id ? updatedBooking : booking
      );

      if (newAlert) {
        this.notifications = [newAlert, ...this.notifications];
      }

      return {
        success: true,
        booking: cloneData(updatedBooking),
      };
    } catch (error: any) {
      await client.query('ROLLBACK').catch(() => undefined);

      console.error('[FleetService] Booking update failed:', error.message);

      return {
        success: false,
        error: 'Unable to update booking. Please try again.',
      };
    } finally {
      client.release();
    }
  }



  async cancelBooking(
    bookingId: string
  ): Promise<{ success: boolean; error?: string }> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const bookingResult = await client.query(
        `SELECT * FROM service_bookings
         WHERE id = $1
         FOR UPDATE`,
        [bookingId]
      );

      if (bookingResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return { success: false, error: 'Booking not found.' };
      }

      const booking = mapDatabaseRows<ServiceBooking>(bookingResult.rows)[0];

      // Preserve financial history: invoices must not lose their booking reference.
      const invoiceResult = await client.query(
        `SELECT id FROM invoices
         WHERE repair_job_id = $1
         LIMIT 1`,
        [bookingId]
      );

      if (invoiceResult.rows.length > 0) {
        await client.query('ROLLBACK');
        return {
          success: false,
          error: 'This booking has an invoice record and cannot be deleted. Cancel the invoice first if appropriate.',
        };
      }

      await client.query(
        `DELETE FROM service_bookings WHERE id = $1`,
        [bookingId]
      );

      const newAlert: FleetNotification = {
        id: `alert-${Date.now()}`,
        type: 'delayed',
        title: 'Service delayed',
        message: `Appointment #${booking.bookingRef} for vehicle ${booking.vehicleReg} was cancelled.`,
        workshop: this.garageConfig.garageName,
        bookingRef: booking.bookingRef,
        timeAgo: 'Just now',
        timestamp: new Date().toISOString(),
        dismissed: false,
      };

      await client.query(
        `INSERT INTO notifications (
          id, type, title, message, workshop,
          booking_ref, inventory_item_id, time_ago,
          "timestamp", dismissed
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          newAlert.id,
          newAlert.type,
          newAlert.title,
          newAlert.message,
          newAlert.workshop,
          newAlert.bookingRef,
          null,
          newAlert.timeAgo,
          newAlert.timestamp,
          newAlert.dismissed,
        ]
      );

      await client.query('COMMIT');

      this.bookings = this.bookings.filter(
        (b) => b.id !== bookingId
      );
      this.notifications = [newAlert, ...this.notifications];

      return { success: true };
    } catch (error: any) {
      await client.query('ROLLBACK').catch(() => undefined);

      console.error('[FleetService] Booking cancellation failed:', error.message);

      return {
        success: false,
        error: 'Unable to cancel booking. Please try again.',
      };
    } finally {
      client.release();
    }
  }



  async approvePreliminaryBooking(
    bookingId: string
  ): Promise<ServiceBooking | null> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const result = await client.query(
        `SELECT * FROM service_bookings
         WHERE id = $1
         FOR UPDATE`,
        [bookingId]
      );

      if (result.rows.length === 0) {
        await client.query('ROLLBACK');
        return null;
      }

      const existing = mapDatabaseRows<ServiceBooking>(result.rows)[0];

      const updated: ServiceBooking = {
        ...existing,
        workflowColumn: 'confirmed_bookings',
        calendarStatus: 'confirmed',
        badgeType: 'drop_off',
        badgeDateStr: 'Ready for Drop off',
      };

      await client.query(
        `UPDATE service_bookings
         SET workflow_column = $2,
             calendar_status = $3,
             badge_type = $4,
             badge_date_str = $5
         WHERE id = $1`,
        [
          bookingId,
          updated.workflowColumn,
          updated.calendarStatus,
          updated.badgeType,
          updated.badgeDateStr,
        ]
      );

      const newAlert: FleetNotification = {
        id: `alert-${Date.now()}`,
        type: 'confirmed',
        title: 'Confirmed booking',
        message: `Preliminary booking approved by Workshop Supervisor. Bay allocation confirmed at ${this.garageConfig.garageName}.`,
        workshop: this.garageConfig.garageName,
        bookingRef: updated.bookingRef,
        timeAgo: 'Just now',
        timestamp: new Date().toISOString(),
        dismissed: false,
      };

      await client.query(
        `INSERT INTO notifications (
          id, type, title, message, workshop,
          booking_ref, inventory_item_id, time_ago,
          "timestamp", dismissed
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          newAlert.id,
          newAlert.type,
          newAlert.title,
          newAlert.message,
          newAlert.workshop,
          newAlert.bookingRef,
          null,
          newAlert.timeAgo,
          newAlert.timestamp,
          newAlert.dismissed,
        ]
      );

      await client.query('COMMIT');

      this.bookings = this.bookings.map((b) =>
        b.id === bookingId ? updated : b
      );
      this.notifications = [newAlert, ...this.notifications];

      return cloneData(updated);
    } catch (error: any) {
      await client.query('ROLLBACK').catch(() => undefined);

      console.error('[FleetService] Booking approval failed:', error.message);
      throw error;
    } finally {
      client.release();
    }
  }



  async rejectPreliminaryBooking(
    bookingId: string
  ): Promise<ServiceBooking | null> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const result = await client.query(
        `SELECT * FROM service_bookings
         WHERE id = $1
         FOR UPDATE`,
        [bookingId]
      );

      if (result.rows.length === 0) {
        await client.query('ROLLBACK');
        return null;
      }

      const existing = mapDatabaseRows<ServiceBooking>(result.rows)[0];

      const updated: ServiceBooking = {
        ...existing,
        workflowColumn: 'service_events_to_book',
        calendarStatus: 'delayed',
        badgeType: 'delayed',
        badgeDateStr: 'Rejected - Reschedule Required',
      };

      await client.query(
        `UPDATE service_bookings
         SET workflow_column = $2,
             calendar_status = $3,
             badge_type = $4,
             badge_date_str = $5
         WHERE id = $1`,
        [
          bookingId,
          updated.workflowColumn,
          updated.calendarStatus,
          updated.badgeType,
          updated.badgeDateStr,
        ]
      );

      await client.query('COMMIT');

      this.bookings = this.bookings.map((b) =>
        b.id === bookingId ? updated : b
      );

      return cloneData(updated);
    } catch (error: any) {
      await client.query('ROLLBACK').catch(() => undefined);

      console.error('[FleetService] Booking rejection failed:', error.message);
      throw error;
    } finally {
      client.release();
    }
  }



  async startConfirmedBooking(
    bookingId: string
  ): Promise<ServiceBooking | null> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const result = await client.query(
        `SELECT * FROM service_bookings
         WHERE id = $1
         FOR UPDATE`,
        [bookingId]
      );

      if (result.rows.length === 0) {
        await client.query('ROLLBACK');
        return null;
      }

      const existing = mapDatabaseRows<ServiceBooking>(result.rows)[0];

      const updated: ServiceBooking = {
        ...existing,
        workflowColumn: 'in_progress',
        calendarStatus: 'planned',
        badgeType: 'pick_up',
        badgeDateStr: 'In Bay - Service Active',
      };

      await client.query(
        `UPDATE service_bookings
         SET workflow_column = $2,
             calendar_status = $3,
             badge_type = $4,
             badge_date_str = $5
         WHERE id = $1`,
        [
          bookingId,
          updated.workflowColumn,
          updated.calendarStatus,
          updated.badgeType,
          updated.badgeDateStr,
        ]
      );

      await client.query('COMMIT');

      this.bookings = this.bookings.map((b) =>
        b.id === bookingId ? updated : b
      );

      return cloneData(updated);
    } catch (error: any) {
      await client.query('ROLLBACK').catch(() => undefined);

      console.error('[FleetService] Starting service failed:', error.message);
      throw error;
    } finally {
      client.release();
    }
  }



  async completeInProgressBooking(
    bookingId: string,
    technicianNotes = 'Service completed according to garage inspection guidelines.',
    invoiceNumber?: string,
    invoiceTotalStr?: string
  ): Promise<ServiceBooking | null> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const bookingResult = await client.query(
        `SELECT * FROM service_bookings
         WHERE id = $1
         FOR UPDATE`,
        [bookingId]
      );

      if (bookingResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return null;
      }

      const booking = mapDatabaseRows<ServiceBooking>(
        bookingResult.rows
      )[0];

      const vehicleResult = await client.query(
        `SELECT * FROM vehicles
         WHERE id = $1
         FOR UPDATE`,
        [booking.vehicleId]
      );

      const veh = vehicleResult.rows.length > 0
        ? mapDatabaseRows<Vehicle>(vehicleResult.rows)[0]
        : undefined;

      const historyItem: ServiceHistoryRecord = {
        id: `hist-${Date.now()}`,
        serviceTitle: booking.serviceActivities,
        workshopLocation: this.garageConfig.garageName,
        completedDate: new Date().toLocaleDateString('en-GB'),
        performedBy: 'Certified Master Tech',
        odometerAtService: veh?.odometer || 85000,
        costEstimate:
          invoiceTotalStr ||
          `${this.garageConfig.currencySymbol} ${booking.labourCharges.toFixed(2)}`,
        invoiceNumber,
        status: 'completed',
        notes: technicianNotes,
      };

      let updatedVeh: Vehicle | undefined;

      if (veh) {
        updatedVeh = {
          ...veh,
          serviceHistory: [historyItem, ...(veh.serviceHistory ?? [])],
          nextServiceDate: '24/12/2026',
        };

        await client.query(
          `UPDATE vehicles
           SET service_history = $2::jsonb,
               next_service_date = $3
           WHERE id = $1`,
          [
            veh.id,
            JSON.stringify(updatedVeh.serviceHistory),
            updatedVeh.nextServiceDate,
          ]
        );
      }

      const updatedBooking: ServiceBooking = {
        ...booking,
        workflowColumn: 'service_events_to_book',
        calendarStatus: 'performed',
        badgeType: 'accepted',
        badgeDateStr: invoiceNumber
          ? `Invoiced (${invoiceNumber})`
          : 'Completed - Ready for Invoice',
      };

      await client.query(
        `UPDATE service_bookings
         SET workflow_column = $2,
             calendar_status = $3,
             badge_type = $4,
             badge_date_str = $5
         WHERE id = $1`,
        [
          bookingId,
          updatedBooking.workflowColumn,
          updatedBooking.calendarStatus,
          updatedBooking.badgeType,
          updatedBooking.badgeDateStr,
        ]
      );

      const newAlert: FleetNotification = {
        id: `alert-${Date.now()}`,
        type: 'performed',
        title: 'Performed',
        message: `${this.garageConfig.garageName} completed ${booking.serviceType || 'service'} for ${booking.vehicleReg}.${invoiceNumber ? ` Invoice ${invoiceNumber} generated.` : ''}`,
        workshop: this.garageConfig.garageName,
        bookingRef: booking.bookingRef,
        timeAgo: 'Just now',
        timestamp: new Date().toISOString(),
        dismissed: false,
      };

      await client.query(
        `INSERT INTO notifications (
          id, type, title, message, workshop,
          booking_ref, inventory_item_id, time_ago,
          "timestamp", dismissed
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          newAlert.id,
          newAlert.type,
          newAlert.title,
          newAlert.message,
          newAlert.workshop,
          newAlert.bookingRef,
          null,
          newAlert.timeAgo,
          newAlert.timestamp,
          newAlert.dismissed,
        ]
      );

      await client.query('COMMIT');

      if (updatedVeh) {
        this.vehicles = this.vehicles.map((v) =>
          v.id === updatedVeh!.id ? updatedVeh! : v
        );
      }

      this.bookings = this.bookings.map((b) =>
        b.id === bookingId ? updatedBooking : b
      );

      this.notifications = [newAlert, ...this.notifications];

      return cloneData(updatedBooking);
    } catch (error: any) {
      await client.query('ROLLBACK').catch(() => undefined);

      console.error('[FleetService] Service completion failed:', error.message);
      throw error;
    } finally {
      client.release();
    }
  }


  // ==========================================================
  // REPAIR JOB CONSUMPTION MUTATORS (ZERO STOCK DEDUCTION)
  // ==========================================================

  async updateJobActualMaterialQty(
    bookingId: string,
    actualLineId: string,
    actualQuantity: number
  ): Promise<{ success: boolean; error?: string; booking?: ServiceBooking }> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const bookingResult = await client.query(
        `SELECT * FROM service_bookings WHERE id = $1 FOR UPDATE`,
        [bookingId]
      );

      if (bookingResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return { success: false, error: 'Repair job not found.' };
      }

      const booking = mapDatabaseRows<ServiceBooking>(bookingResult.rows)[0];

      if (booking.invoiceStatus === 'generated') {
        await client.query('ROLLBACK');
        return {
          success: false,
          error: 'Materials locked after invoice generation.',
        };
      }

      const qty = Math.max(0, roundQty(actualQuantity));

      const updated: ServiceBooking = {
        ...booking,
        actualMaterials: booking.actualMaterials.map((item) =>
          item.id === actualLineId
            ? { ...item, actualQuantity: qty }
            : item
        ),
      };

      await client.query(
        `UPDATE service_bookings
         SET actual_materials = $1::jsonb
         WHERE id = $2`,
        [JSON.stringify(updated.actualMaterials), bookingId]
      );

      await client.query('COMMIT');

      this.bookings = this.bookings.map((item) =>
        item.id === bookingId ? updated : item
      );

      return { success: true, booking: cloneData(updated) };
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Failed to update actual material quantity:', error);
      return { success: false, error: 'Failed to update material quantity.' };
    } finally {
      client.release();
    }
  }



  async addJobAdditionalMaterial(
    bookingId: string,
    payload: {
      inventoryItemId: string;
      quantity: number;
      unitPrice?: number;
      reason: string;
    }
  ): Promise<{ success: boolean; error?: string; booking?: ServiceBooking }> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const bookingResult = await client.query(
        `SELECT * FROM service_bookings WHERE id = $1 FOR UPDATE`,
        [bookingId]
      );

      if (bookingResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return { success: false, error: 'Repair job not found.' };
      }

      const booking = mapDatabaseRows<ServiceBooking>(bookingResult.rows)[0];

      if (booking.invoiceStatus === 'generated') {
        await client.query('ROLLBACK');
        return {
          success: false,
          error: 'Cannot modify materials after invoice is generated.',
        };
      }

      const inventoryResult = await client.query(
        `SELECT * FROM inventory_items WHERE id = $1`,
        [payload.inventoryItemId]
      );

      if (inventoryResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return {
          success: false,
          error: 'Selected spare part not found in inventory.',
        };
      }

      const invItem = mapDatabaseRows<InventoryItem>(inventoryResult.rows)[0];

      const qty = roundQty(payload.quantity);
      if (qty <= 0) {
        await client.query('ROLLBACK');
        return { success: false, error: 'Quantity must be greater than zero.' };
      }

      const price =
        payload.unitPrice !== undefined
          ? roundMoney(payload.unitPrice)
          : invItem.sellingPrice;

      const newLine: JobAdditionalMaterialLine = {
        id: `add-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        inventoryItemId: invItem.id,
        partName: invItem.partName,
        sku: invItem.sku,
        unit: invItem.unit,
        quantity: qty,
        unitPrice: price,
        reason:
          (payload.reason || '').trim() ||
          'Additional repair requirement found during inspection',
      };

      const updated: ServiceBooking = {
        ...booking,
        additionalMaterials: [...(booking.additionalMaterials || []), newLine],
      };

      await client.query(
        `UPDATE service_bookings
         SET additional_materials = $1::jsonb
         WHERE id = $2`,
        [JSON.stringify(updated.additionalMaterials), bookingId]
      );

      await client.query('COMMIT');

      this.bookings = this.bookings.map((item) =>
        item.id === bookingId ? updated : item
      );

      return { success: true, booking: cloneData(updated) };
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Failed to add additional job material:', error);
      return { success: false, error: 'Failed to add additional material.' };
    } finally {
      client.release();
    }
  }

  async updateJobAdditionalMaterial(
    bookingId: string,
    lineId: string,
    updates: Partial<Pick<JobAdditionalMaterialLine, 'quantity' | 'unitPrice' | 'reason'>>
  ): Promise<{ success: boolean; error?: string; booking?: ServiceBooking }> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const bookingResult = await client.query(
        `SELECT * FROM service_bookings WHERE id = $1 FOR UPDATE`,
        [bookingId]
      );

      if (bookingResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return { success: false, error: 'Repair job not found.' };
      }

      const booking = mapDatabaseRows<ServiceBooking>(bookingResult.rows)[0];

      if (booking.invoiceStatus === 'generated') {
        await client.query('ROLLBACK');
        return {
          success: false,
          error: 'Cannot modify materials after invoice is generated.',
        };
      }

      const updated: ServiceBooking = {
        ...booking,
        additionalMaterials: (booking.additionalMaterials || []).map((material) =>
          material.id === lineId
            ? {
              ...material,
              quantity:
                updates.quantity !== undefined
                  ? Math.max(0, roundQty(updates.quantity))
                  : material.quantity,
              unitPrice:
                updates.unitPrice !== undefined
                  ? Math.max(0, roundMoney(updates.unitPrice))
                  : material.unitPrice,
              reason:
                updates.reason !== undefined
                  ? updates.reason
                  : material.reason,
            }
            : material
        ),
      };

      await client.query(
        `UPDATE service_bookings
         SET additional_materials = $1::jsonb
         WHERE id = $2`,
        [JSON.stringify(updated.additionalMaterials), bookingId]
      );

      await client.query('COMMIT');

      this.bookings = this.bookings.map((item) =>
        item.id === bookingId ? updated : item
      );

      return { success: true, booking: cloneData(updated) };
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Failed to update additional job material:', error);
      return { success: false, error: 'Failed to update additional material.' };
    } finally {
      client.release();
    }
  }

  async removeJobAdditionalMaterial(
    bookingId: string,
    lineId: string
  ): Promise<{ success: boolean; error?: string; booking?: ServiceBooking }> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const bookingResult = await client.query(
        `SELECT * FROM service_bookings WHERE id = $1 FOR UPDATE`,
        [bookingId]
      );

      if (bookingResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return { success: false, error: 'Repair job not found.' };
      }

      const booking = mapDatabaseRows<ServiceBooking>(bookingResult.rows)[0];

      if (booking.invoiceStatus === 'generated') {
        await client.query('ROLLBACK');
        return {
          success: false,
          error: 'Cannot modify materials after invoice is generated.',
        };
      }

      const updated: ServiceBooking = {
        ...booking,
        additionalMaterials: (booking.additionalMaterials || []).filter(
          (material) => material.id !== lineId
        ),
      };

      await client.query(
        `UPDATE service_bookings
         SET additional_materials = $1::jsonb
         WHERE id = $2`,
        [JSON.stringify(updated.additionalMaterials), bookingId]
      );

      await client.query('COMMIT');

      this.bookings = this.bookings.map((item) =>
        item.id === bookingId ? updated : item
      );

      return { success: true, booking: cloneData(updated) };
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Failed to remove additional job material:', error);
      return { success: false, error: 'Failed to remove additional material.' };
    } finally {
      client.release();
    }
  }

  async updateJobChargesAndNotes(
    bookingId: string,
    updates: {
      labourCharges?: number;
      additionalServiceCharges?: number;
      discountAmount?: number;
      workPerformedDescription?: string;
      customerName?: string;
      customerPhone?: string;
      customerEmail?: string;
    }
  ): Promise<{ success: boolean; error?: string; booking?: ServiceBooking }> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const bookingResult = await client.query(
        `SELECT * FROM service_bookings WHERE id = $1 FOR UPDATE`,
        [bookingId]
      );

      if (bookingResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return { success: false, error: 'Repair job not found.' };
      }

      const booking = mapDatabaseRows<ServiceBooking>(bookingResult.rows)[0];

      if (booking.invoiceStatus === 'generated') {
        await client.query('ROLLBACK');
        return {
          success: false,
          error: 'Cannot edit job charges after invoice is generated.',
        };
      }

      const updated: ServiceBooking = {
        ...booking,
        ...updates,
        labourCharges:
          updates.labourCharges !== undefined
            ? Math.max(0, roundMoney(updates.labourCharges))
            : booking.labourCharges,
        additionalServiceCharges:
          updates.additionalServiceCharges !== undefined
            ? Math.max(0, roundMoney(updates.additionalServiceCharges))
            : booking.additionalServiceCharges,
        discountAmount:
          updates.discountAmount !== undefined
            ? Math.max(0, roundMoney(updates.discountAmount))
            : booking.discountAmount,
      };

      await client.query(
        `UPDATE service_bookings
         SET labour_charges = $1,
             additional_service_charges = $2,
             discount_amount = $3,
             work_performed_description = $4,
             customer_name = $5,
             customer_phone = $6,
             customer_email = $7
         WHERE id = $8`,
        [
          updated.labourCharges,
          updated.additionalServiceCharges,
          updated.discountAmount,
          updated.workPerformedDescription ?? null,
          updated.customerName ?? null,
          updated.customerPhone ?? null,
          updated.customerEmail ?? null,
          bookingId,
        ]
      );

      await client.query('COMMIT');

      this.bookings = this.bookings.map((item) =>
        item.id === bookingId ? updated : item
      );

      return { success: true, booking: cloneData(updated) };
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Failed to update repair job charges and notes:', error);
      return { success: false, error: 'Failed to update repair job details.' };
    } finally {
      client.release();
    }
  }


  // ==========================================================
  // INVOICE GENERATION (ATOMIC STOCK DEDUCTION + IDEMPOTENCY)
  // ==========================================================

  async generateInvoiceForBooking(params: {
    bookingId: string;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    odometerReading: number;
    workPerformed: string;
    labourCharges: number;
    additionalServiceCharges: number;
    discountAmount: number;
    paymentStatus: InvoicePaymentStatus;
    amountPaid: number;
    paymentMethod: InvoicePaymentMethod;
  }): Promise<{ success: boolean; error?: string; invoice?: Invoice }> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Lock the booking to prevent duplicate invoice generation.
      const bookingResult = await client.query(
        'SELECT * FROM service_bookings WHERE id = $1 FOR UPDATE',
        [params.bookingId]
      );

      if (bookingResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return { success: false, error: 'Repair job not found.' };
      }

      const booking = mapDatabaseRows<ServiceBooking>(bookingResult.rows)[0];

      const existingInvoiceResult = await client.query(
        `SELECT invoice_number
         FROM invoices
         WHERE repair_job_id = $1 AND status = 'active'
         LIMIT 1`,
        [booking.id]
      );

      if (existingInvoiceResult.rows.length > 0 || booking.invoiceStatus === 'generated') {
        await client.query('ROLLBACK');
        return {
          success: false,
          error: `Invoice ${existingInvoiceResult.rows[0]?.invoice_number || booking.invoiceNumber} has already been generated for this repair job. Duplicate stock deduction prevented.`,
        };
      }

      // Lock the garage configuration so invoice numbers remain sequential.
      const configResult = await client.query(
        'SELECT * FROM garage_config ORDER BY id LIMIT 1 FOR UPDATE'
      );

      if (configResult.rows.length === 0) {
        throw new Error('Garage configuration was not found.');
      }

      const garageConfig = mapDatabaseRows<GarageConfig>(configResult.rows)[0];

      // Build invoice line items from actual and additional materials.
      const invoiceId = `inv-doc-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
      const lineItems: InvoiceLineItem[] = [];

      for (const act of booking.actualMaterials || []) {
        const qty = roundQty(act.actualQuantity);
        if (qty <= 0) continue;

        const unitPrice = roundMoney(act.unitPrice);

        lineItems.push({
          id: `${invoiceId}-ili-est-${act.id}`,
          inventoryItemId: act.inventoryItemId,
          partName: act.partName,
          sku: act.sku,
          unit: act.unit,
          materialSource: 'estimated_actual',
          estimatedQuantity: act.estimatedQuantity,
          quantity: qty,
          unitPrice,
          lineTotal: roundMoney(qty * unitPrice),
        });
      }

      for (const add of booking.additionalMaterials || []) {
        const qty = roundQty(add.quantity);
        if (qty <= 0) continue;

        const unitPrice = roundMoney(add.unitPrice);

        lineItems.push({
          id: `${invoiceId}-ili-add-${add.id}`,
          inventoryItemId: add.inventoryItemId,
          partName: add.partName,
          sku: add.sku,
          unit: add.unit,
          materialSource: 'additional',
          quantity: qty,
          unitPrice,
          lineTotal: roundMoney(qty * unitPrice),
          reason: add.reason,
        });
      }

      // Combine quantities when the same inventory item appears more than once.
      const totalConsumedByItem = new Map<string, number>();

      for (const li of lineItems) {
        const current = totalConsumedByItem.get(li.inventoryItemId) || 0;
        totalConsumedByItem.set(
          li.inventoryItemId,
          roundQty(current + li.quantity)
        );
      }

      // Lock inventory records in sorted order to reduce deadlock risk.
      const inventoryIds = [...totalConsumedByItem.keys()].sort();
      const lockedInventory = new Map<string, InventoryItem>();

      for (const inventoryId of inventoryIds) {
        const result = await client.query(
          'SELECT * FROM inventory_items WHERE id = $1 FOR UPDATE',
          [inventoryId]
        );

        if (result.rows.length === 0) {
          throw new Error(
            `Inventory record missing for item ID "${inventoryId}". Transaction rolled back.`
          );
        }

        const item = mapDatabaseRows<InventoryItem>(result.rows)[0];
        const requiredQty = totalConsumedByItem.get(inventoryId)!;

        if (roundQty(item.quantityOnHand) < requiredQty) {
          throw new Error(
            `Insufficient stock for "${item.partName}" (${item.sku}). Required: ${requiredQty} ${item.unit}, Available: ${item.quantityOnHand} ${item.unit}. Transaction rolled back — please restock or adjust actual quantity.`
          );
        }

        lockedInventory.set(inventoryId, item);
      }

      // Calculate invoice totals using the locked garage configuration.
      const materialsSubtotal = roundMoney(
        lineItems.reduce((sum, li) => sum + li.lineTotal, 0)
      );

      const labour = Math.max(0, roundMoney(params.labourCharges));
      const additionalSvc = Math.max(0, roundMoney(params.additionalServiceCharges));
      const discount = Math.max(0, roundMoney(params.discountAmount));

      const preTaxTotal = Math.max(
        0,
        roundMoney(materialsSubtotal + labour + additionalSvc - discount)
      );

      const taxAmount = garageConfig.taxEnabled
        ? roundMoney((preTaxTotal * garageConfig.taxRatePercent) / 100)
        : 0;

      const finalPayableAmount = roundMoney(preTaxTotal + taxAmount);

      const nowIso = new Date().toISOString();
      const invoiceSeq = garageConfig.nextInvoiceSequence;
      const invoiceNumber = `${garageConfig.invoicePrefix}-${invoiceSeq}`;

      let amountPaid = 0;

      if (params.paymentStatus === 'Paid') {
        amountPaid = finalPayableAmount;
      } else if (params.paymentStatus === 'Partially Paid') {
        amountPaid = Math.min(
          finalPayableAmount,
          Math.max(0, roundMoney(params.amountPaid))
        );
      }

      const newInvoice: Invoice = {
        id: invoiceId,
        invoiceNumber,
        repairJobId: booking.id,
        bookingRef: booking.bookingRef,
        invoiceDate: nowIso.slice(0, 10),
        createdAt: nowIso,
        customerName:
          (params.customerName || '').trim() ||
          booking.customerName ||
          'Fleet Customer',
        customerPhone:
          (params.customerPhone || '').trim() ||
          booking.customerPhone ||
          '-',
        customerEmail:
          params.customerEmail?.trim() ||
          booking.customerEmail ||
          '',
        vehicleId: booking.vehicleId,
        vehicleReg: booking.vehicleReg,
        vehicleMakeModel: booking.vehicleModel,
        odometerReading: params.odometerReading,
        serviceType: booking.serviceType || 'General Service',
        workPerformed:
          (params.workPerformed || '').trim() ||
          booking.workPerformedDescription ||
          booking.serviceActivities,
        lineItems,
        materialsSubtotal,
        labourCharges: labour,
        additionalServiceCharges: additionalSvc,
        discountAmount: discount,
        taxEnabled: garageConfig.taxEnabled,
        taxRatePercent: garageConfig.taxEnabled
          ? garageConfig.taxRatePercent
          : 0,
        taxAmount,
        finalPayableAmount,
        paymentStatus: params.paymentStatus,
        amountPaid,
        paymentMethod: params.paymentMethod,
        status: 'active',
        garageSnapshot: { ...garageConfig },
      };

      // Insert invoice header.
      await client.query(
        `INSERT INTO invoices (
          id, invoice_number, repair_job_id, booking_ref,
          invoice_date, created_at, customer_name, customer_phone,
          customer_email, vehicle_id, vehicle_reg, vehicle_make_model,
          odometer_reading, service_type, work_performed,
          materials_subtotal, labour_charges, additional_service_charges,
          discount_amount, tax_enabled, tax_rate_percent, tax_amount,
          final_payable_amount, payment_status, amount_paid,
          payment_method, status, garage_snapshot
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15, $16, $17, $18,
          $19, $20, $21, $22, $23, $24, $25, $26, $27, $28
        )`,
        [
          newInvoice.id,
          newInvoice.invoiceNumber,
          newInvoice.repairJobId,
          newInvoice.bookingRef,
          newInvoice.invoiceDate,
          newInvoice.createdAt,
          newInvoice.customerName,
          newInvoice.customerPhone,
          newInvoice.customerEmail || null,
          newInvoice.vehicleId,
          newInvoice.vehicleReg,
          newInvoice.vehicleMakeModel,
          newInvoice.odometerReading,
          newInvoice.serviceType,
          newInvoice.workPerformed,
          newInvoice.materialsSubtotal,
          newInvoice.labourCharges,
          newInvoice.additionalServiceCharges,
          newInvoice.discountAmount,
          newInvoice.taxEnabled,
          newInvoice.taxRatePercent,
          newInvoice.taxAmount,
          newInvoice.finalPayableAmount,
          newInvoice.paymentStatus,
          newInvoice.amountPaid,
          newInvoice.paymentMethod,
          newInvoice.status,
          JSON.stringify(newInvoice.garageSnapshot),
        ]
      );

      // Insert invoice line items.
      for (const li of lineItems) {
        await client.query(
          `INSERT INTO invoice_line_items (
            id, invoice_id, inventory_item_id, part_name, sku,
            unit, material_source, estimated_quantity, quantity,
            unit_price, line_total, reason
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [
            li.id,
            invoiceId,
            li.inventoryItemId,
            li.partName,
            li.sku,
            li.unit,
            li.materialSource,
            li.estimatedQuantity ?? null,
            li.quantity,
            li.unitPrice,
            li.lineTotal,
            li.reason ?? null,
          ]
        );
      }

      // Deduct inventory and record stock movements.
      const newMovements: StockMovement[] = [];
      const updatedInventory = new Map<string, InventoryItem>();
      const newlyLowItems: InventoryItem[] = [];

      for (const [inventoryId, requiredQty] of totalConsumedByItem.entries()) {
        const item = lockedInventory.get(inventoryId)!;
        const previousQuantity = roundQty(item.quantityOnHand);
        const updatedQuantity = roundQty(previousQuantity - requiredQty);

        const updateResult = await client.query(
          `UPDATE inventory_items
           SET quantity_on_hand = $2, updated_at = $3
           WHERE id = $1
           RETURNING *`,
          [inventoryId, updatedQuantity, nowIso]
        );

        const updatedItem = mapDatabaseRows<InventoryItem>(updateResult.rows)[0];
        updatedInventory.set(inventoryId, updatedItem);

        const movementId = `txn-${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
        const transactionCode = `TXN-${Date.now()}-${Math.floor(Math.random() * 100000)}`;

        const movement: StockMovement = {
          id: movementId,
          transactionCode,
          inventoryItemId: updatedItem.id,
          partName: updatedItem.partName,
          sku: updatedItem.sku,
          unit: updatedItem.unit,
          transactionType: 'service_consumption',
          previousQuantity,
          quantityDelta: -requiredQty,
          updatedQuantity,
          repairJobId: booking.bookingRef,
          invoiceNumber,
          timestamp: nowIso,
          performedBy: 'Workshop Billing & Mechanic',
          remarks: lineItems
            .filter((li) => li.inventoryItemId === inventoryId)
            .map((li) =>
              li.materialSource === 'additional'
                ? `Additional part used: ${li.reason || 'Unplanned repair'}`
                : `Actual consumption for ${booking.serviceType || 'service'}`
            )
            .join('; '),
        };

        await client.query(
          `INSERT INTO stock_movements (
            id, transaction_code, inventory_item_id, part_name, sku,
            unit, transaction_type, previous_quantity, quantity_delta,
            updated_quantity, repair_job_id, invoice_number, supplier_id,
            supplier_name, "timestamp", performed_by, remarks
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9,
            $10, $11, $12, $13, $14, $15, $16, $17
          )`,
          [
            movement.id,
            movement.transactionCode,
            movement.inventoryItemId,
            movement.partName,
            movement.sku,
            movement.unit,
            movement.transactionType,
            movement.previousQuantity,
            movement.quantityDelta,
            movement.updatedQuantity,
            movement.repairJobId,
            movement.invoiceNumber,
            updatedItem.supplierId || null,
            updatedItem.supplierName || null,
            movement.timestamp,
            movement.performedBy,
            movement.remarks,
          ]
        );

        newMovements.push(movement);

        if (updatedItem.isActive && updatedItem.quantityOnHand < updatedItem.minimumStock) {
          newlyLowItems.push(updatedItem);
        }
      }

      // Update vehicle service history.
      const vehicleResult = await client.query(
        'SELECT * FROM vehicles WHERE id = $1 FOR UPDATE',
        [booking.vehicleId]
      );

      if (vehicleResult.rows.length === 0) {
        throw new Error('Vehicle record was not found.');
      }

      const vehicle = mapDatabaseRows<Vehicle>(vehicleResult.rows)[0];

      const historyItem: ServiceHistoryRecord = {
        id: `hist-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        serviceTitle: booking.serviceType || booking.serviceActivities,
        workshopLocation: garageConfig.garageName,
        completedDate: new Date().toLocaleDateString('en-GB'),
        performedBy: 'Certified Garage Tech',
        odometerAtService: params.odometerReading,
        costEstimate: `${garageConfig.currencySymbol}${finalPayableAmount.toLocaleString('en-IN', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`,
        invoiceNumber,
        status: 'completed',
        notes: newInvoice.workPerformed,
      };

      const updatedVehicle: Vehicle = {
        ...vehicle,
        odometer: Math.max(vehicle.odometer, params.odometerReading),
        customerName: newInvoice.customerName,
        customerPhone: newInvoice.customerPhone,
        customerEmail: newInvoice.customerEmail,
        serviceHistory: [historyItem, ...(vehicle.serviceHistory || [])],
      };

      await client.query(
        `UPDATE vehicles
         SET odometer = $2,
             customer_name = $3,
             customer_phone = $4,
             customer_email = $5,
             service_history = $6::jsonb
         WHERE id = $1`,
        [
          updatedVehicle.id,
          updatedVehicle.odometer,
          updatedVehicle.customerName || null,
          updatedVehicle.customerPhone || null,
          updatedVehicle.customerEmail || null,
          JSON.stringify(updatedVehicle.serviceHistory),
        ]
      );

      // Update booking invoice details and workflow status.
      const updatedBooking: ServiceBooking = {
        ...booking,
        labourCharges: labour,
        additionalServiceCharges: additionalSvc,
        discountAmount: discount,
        workPerformedDescription: newInvoice.workPerformed,
        customerName: newInvoice.customerName,
        customerPhone: newInvoice.customerPhone,
        customerEmail: newInvoice.customerEmail,
        invoiceId,
        invoiceNumber,
        invoiceStatus: 'generated',
        workflowColumn: 'service_events_to_book',
        calendarStatus: 'performed',
        badgeType: 'accepted',
        badgeDateStr: `Invoiced · ${invoiceNumber}`,
      };

      await client.query(
        `UPDATE service_bookings
         SET labour_charges = $2,
             additional_service_charges = $3,
             discount_amount = $4,
             work_performed_description = $5,
             customer_name = $6,
             customer_phone = $7,
             customer_email = $8,
             invoice_id = $9,
             invoice_number = $10,
             invoice_status = $11,
             workflow_column = $12,
             calendar_status = $13,
             badge_type = $14,
             badge_date_str = $15
         WHERE id = $1`,
        [
          updatedBooking.id,
          updatedBooking.labourCharges,
          updatedBooking.additionalServiceCharges,
          updatedBooking.discountAmount,
          updatedBooking.workPerformedDescription || '',
          updatedBooking.customerName || null,
          updatedBooking.customerPhone || null,
          updatedBooking.customerEmail || null,
          updatedBooking.invoiceId,
          updatedBooking.invoiceNumber,
          updatedBooking.invoiceStatus,
          updatedBooking.workflowColumn,
          updatedBooking.calendarStatus,
          updatedBooking.badgeType,
          updatedBooking.badgeDateStr,
        ]
      );

      // Advance the invoice sequence.
      const updatedGarageConfig: GarageConfig = {
        ...garageConfig,
        nextInvoiceSequence: garageConfig.nextInvoiceSequence + 1,
        updatedAt: nowIso,
      };

      await client.query(
        `UPDATE garage_config
         SET next_invoice_sequence = $2, updated_at = $3
         WHERE id = $1`,
        [
          updatedGarageConfig.id || 'default-garage',
          updatedGarageConfig.nextInvoiceSequence,
          nowIso,
        ]
      );

      // Create the performed notification.
      const perfAlert: FleetNotification = {
        id: `alert-inv-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        type: 'performed',
        title: 'Performed',
        message: `Invoice ${invoiceNumber} (${garageConfig.currencySymbol}${finalPayableAmount.toFixed(2)}) generated for ${booking.vehicleReg}. Inventory deducted.`,
        workshop: garageConfig.garageName,
        bookingRef: booking.bookingRef,
        timeAgo: 'Just now',
        timestamp: nowIso,
        dismissed: false,
      };

      await client.query(
        `INSERT INTO notifications (
          id, type, title, message, workshop, booking_ref,
          inventory_item_id, time_ago, "timestamp", dismissed
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          perfAlert.id,
          perfAlert.type,
          perfAlert.title,
          perfAlert.message,
          perfAlert.workshop,
          perfAlert.bookingRef || null,
          null,
          perfAlert.timeAgo,
          perfAlert.timestamp,
          perfAlert.dismissed,
        ]
      );

      // Create low-stock notifications inside this same transaction.
      const lowStockAlerts: FleetNotification[] = [];

      for (const item of newlyLowItems) {
        const alert = await this.pushLowStockNotificationIfNeeded(item, client);
        if (alert) lowStockAlerts.push(alert);
      }

      await client.query('COMMIT');

      // Update in-memory state only after the database commit succeeds.
      this.inventory = this.inventory.map(
        (item) => updatedInventory.get(item.id) || item
      );
      this.stockMovements = [...newMovements.reverse(), ...this.stockMovements];
      this.invoices = [newInvoice, ...this.invoices];
      this.garageConfig = updatedGarageConfig;
      this.vehicles = this.vehicles.map(
        (item) => item.id === updatedVehicle.id ? updatedVehicle : item
      );
      this.bookings = this.bookings.map(
        (item) => item.id === updatedBooking.id ? updatedBooking : item
      );
      this.notifications = [
        ...lowStockAlerts,
        perfAlert,
        ...this.notifications,
      ];

      return { success: true, invoice: cloneData(newInvoice) };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);

      const message = error instanceof Error ? error.message : 'Invoice generation failed.';

      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        (error as { code?: string }).code === '23505'
      ) {
        return {
          success: false,
          error: 'An invoice with this number or an active invoice for this repair job already exists. Please refresh and try again.',
        };
      }

      return { success: false, error: message };
    } finally {
      client.release();
    }
  }



  async updateInvoicePayment(
    invoiceId: string,
    updates: {
      paymentStatus: InvoicePaymentStatus;
      amountPaid: number;
      paymentMethod: InvoicePaymentMethod;
    }
  ): Promise<{ success: boolean; invoice?: Invoice }> {
    const result = await pool.query(
      `UPDATE invoices
       SET payment_status = $2,
           amount_paid = CASE
             WHEN $2 = 'Paid' THEN final_payable_amount
             WHEN $2 = 'Unpaid' THEN 0
             ELSE LEAST(
               final_payable_amount,
               GREATEST(0, $3)
             )
           END,
           payment_method = $4
       WHERE id = $1 AND status = 'active'
       RETURNING *`,
      [
        invoiceId,
        updates.paymentStatus,
        Math.max(0, roundMoney(updates.amountPaid)),
        updates.paymentMethod,
      ]
    );

    if (result.rows.length === 0) {
      return { success: false };
    }

    const invoiceRow = mapDatabaseRows<Invoice>(result.rows)[0];

    const lineResult = await pool.query(
      'SELECT * FROM invoice_line_items WHERE invoice_id = $1 ORDER BY id',
      [invoiceId]
    );

    const updated: Invoice = {
      ...invoiceRow,
      lineItems: mapDatabaseRows<InvoiceLineItem>(lineResult.rows),
    };

    this.invoices = this.invoices.map(
      (invoice) => invoice.id === invoiceId ? updated : invoice
    );

    return { success: true, invoice: cloneData(updated) };
  }



  async cancelInvoice(
    invoiceId: string,
    reason = 'Cancelled by authorized garage manager'
  ): Promise<{ success: boolean; error?: string; invoice?: Invoice }> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const invoiceResult = await client.query(
        'SELECT * FROM invoices WHERE id = $1 FOR UPDATE',
        [invoiceId]
      );

      if (invoiceResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return { success: false, error: 'Invoice not found.' };
      }

      const invoiceRow = mapDatabaseRows<Invoice>(invoiceResult.rows)[0];

      if (invoiceRow.status === 'cancelled') {
        await client.query('ROLLBACK');
        return {
          success: false,
          error: 'Invoice is already cancelled and stock was previously restored.',
        };
      }

      const lineResult = await client.query(
        'SELECT * FROM invoice_line_items WHERE invoice_id = $1 ORDER BY id',
        [invoiceId]
      );

      const lineItems = mapDatabaseRows<InvoiceLineItem>(lineResult.rows);

      const invoice: Invoice = {
        ...invoiceRow,
        lineItems,
      };

      // Combine quantities for each inventory item.
      const quantitiesToRestore = new Map<string, number>();

      for (const li of lineItems) {
        const current = quantitiesToRestore.get(li.inventoryItemId) || 0;
        quantitiesToRestore.set(
          li.inventoryItemId,
          roundQty(current + li.quantity)
        );
      }

      const inventoryIds = [...quantitiesToRestore.keys()].sort();
      const updatedInventory = new Map<string, InventoryItem>();
      const reversalMovements: StockMovement[] = [];
      const nowIso = new Date().toISOString();

      // Lock inventory rows in a consistent order.
      for (const inventoryId of inventoryIds) {
        const itemResult = await client.query(
          'SELECT * FROM inventory_items WHERE id = $1 FOR UPDATE',
          [inventoryId]
        );

        if (itemResult.rows.length === 0) {
          throw new Error(
            `Inventory record ${inventoryId} was not found. Invoice cancellation was rolled back.`
          );
        }

        const item = mapDatabaseRows<InventoryItem>(itemResult.rows)[0];
        const restoreQty = quantitiesToRestore.get(inventoryId)!;
        const previousQuantity = roundQty(item.quantityOnHand);
        const updatedQuantity = roundQty(previousQuantity + restoreQty);

        const updateResult = await client.query(
          `UPDATE inventory_items
           SET quantity_on_hand = $2, updated_at = $3
           WHERE id = $1
           RETURNING *`,
          [inventoryId, updatedQuantity, nowIso]
        );

        const updatedItem = mapDatabaseRows<InventoryItem>(updateResult.rows)[0];
        updatedInventory.set(inventoryId, updatedItem);

        const movementId = `txn-rev-${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
        const transactionCode = `TXN-${Date.now()}-${Math.floor(Math.random() * 100000)}`;

        const movement: StockMovement = {
          id: movementId,
          transactionCode,
          inventoryItemId: updatedItem.id,
          partName: updatedItem.partName,
          sku: updatedItem.sku,
          unit: updatedItem.unit,
          transactionType: 'invoice_reversal',
          previousQuantity,
          quantityDelta: restoreQty,
          updatedQuantity,
          repairJobId: invoice.bookingRef,
          invoiceNumber: invoice.invoiceNumber,
          supplierId: updatedItem.supplierId,
          supplierName: updatedItem.supplierName,
          timestamp: nowIso,
          performedBy: 'Garage Manager',
          remarks: `Stock restored from cancelled invoice ${invoice.invoiceNumber}: ${reason}`,
        };

        await client.query(
          `INSERT INTO stock_movements (
            id, transaction_code, inventory_item_id, part_name, sku,
            unit, transaction_type, previous_quantity, quantity_delta,
            updated_quantity, repair_job_id, invoice_number, supplier_id,
            supplier_name, "timestamp", performed_by, remarks
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9,
            $10, $11, $12, $13, $14, $15, $16, $17
          )`,
          [
            movement.id,
            movement.transactionCode,
            movement.inventoryItemId,
            movement.partName,
            movement.sku,
            movement.unit,
            movement.transactionType,
            movement.previousQuantity,
            movement.quantityDelta,
            movement.updatedQuantity,
            movement.repairJobId,
            movement.invoiceNumber,
            movement.supplierId || null,
            movement.supplierName || null,
            movement.timestamp,
            movement.performedBy,
            movement.remarks,
          ]
        );

        reversalMovements.push(movement);
      }

      // Mark invoice cancelled.
      const cancelledResult = await client.query(
        `UPDATE invoices
         SET status = 'cancelled',
             cancelled_at = $2,
             cancel_reason = $3
         WHERE id = $1
         RETURNING *`,
        [invoiceId, nowIso, reason]
      );

      const updatedInvoice: Invoice = {
        ...mapDatabaseRows<Invoice>(cancelledResult.rows)[0],
        lineItems,
      };

      // Restore the booking to the in-progress workflow.
      const bookingResult = await client.query(
        'SELECT * FROM service_bookings WHERE id = $1 FOR UPDATE',
        [invoice.repairJobId]
      );

      if (bookingResult.rows.length === 0) {
        throw new Error('The repair booking associated with this invoice was not found.');
      }

      const booking = mapDatabaseRows<ServiceBooking>(bookingResult.rows)[0];

      const updatedBooking: ServiceBooking = {
        ...booking,
        invoiceStatus: 'cancelled',
        invoiceId: undefined,
        invoiceNumber: undefined,
        workflowColumn: 'in_progress',
        calendarStatus: 'planned',
        badgeType: 'pick_up',
        badgeDateStr: `Invoice ${invoice.invoiceNumber} Cancelled`,
      };

      await client.query(
        `UPDATE service_bookings
         SET invoice_status = 'cancelled',
             invoice_id = NULL,
             invoice_number = NULL,
             workflow_column = 'in_progress',
             calendar_status = 'planned',
             badge_type = 'pick_up',
             badge_date_str = $2
         WHERE id = $1`,
        [booking.id, updatedBooking.badgeDateStr]
      );

      await client.query('COMMIT');

      // Update application memory only after successful commit.
      this.inventory = this.inventory.map(
        (item) => updatedInventory.get(item.id) || item
      );

      this.stockMovements = [
        ...reversalMovements.reverse(),
        ...this.stockMovements,
      ];

      this.invoices = this.invoices.map(
        (item) => item.id === invoiceId ? updatedInvoice : item
      );

      this.bookings = this.bookings.map(
        (item) => item.id === booking.id ? updatedBooking : item
      );

      return {
        success: true,
        invoice: cloneData(updatedInvoice),
      };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);

      return {
        success: false,
        error: error instanceof Error
          ? error.message
          : 'Invoice cancellation failed.',
      };
    } finally {
      client.release();
    }
  }


  // ==========================================================
  // NOTIFICATIONS
  // ==========================================================

  async dismissNotification(id: string): Promise<void> {
    await pool.query(
      `UPDATE notifications
       SET dismissed = true
       WHERE id = $1`,
      [id]
    );

    this.notifications = this.notifications.map((notification) =>
      notification.id === id
        ? { ...notification, dismissed: true }
        : notification
    );
  }

  async dismissAllNotifications(): Promise<void> {
    await pool.query(
      `UPDATE notifications
       SET dismissed = true
       WHERE dismissed = false`
    );

    this.notifications = this.notifications.map((notification) => ({
      ...notification,
      dismissed: true,
    }));
  }

  async resetNotifications(): Promise<FleetNotification[]> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Remove the existing notification list.
      await client.query('DELETE FROM notifications');

      // Restore the initial notification records.
      for (const notification of INITIAL_NOTIFICATIONS) {
        await client.query(
          `INSERT INTO notifications (
            id, type, title, message, workshop,
            booking_ref, inventory_item_id, time_ago,
            "timestamp", dismissed
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            notification.id,
            notification.type,
            notification.title,
            notification.message,
            notification.workshop,
            notification.bookingRef || null,
            notification.inventoryItemId || null,
            notification.timeAgo,
            notification.timestamp,
            notification.dismissed,
          ]
        );
      }

      await client.query('COMMIT');

      this.notifications = cloneData(INITIAL_NOTIFICATIONS);

      return cloneData(this.notifications);
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }



  async simulateFleetGpsTick(): Promise<Vehicle[]> {
    const nowIso = new Date().toISOString();

    // Calculate the next GPS state without changing application memory yet.
    const updatedVehicles = this.vehicles.map((v, idx) => {
      const fallback =
        INITIAL_VEHICLES[idx % INITIAL_VEHICLES.length]?.telemetryLocation;

      const loc = v.telemetryLocation || fallback || {
        lat: 12.95,
        lng: 77.60,
        hubName: 'Logistics Hub',
        corridor: 'NH-44 Corridor',
        speedKmh: 0,
        headingDeg: 90,
        gpsStatus: 'Yard / Idle' as const,
        routeSummary: 'Standby',
        lastUpdated: nowIso,
      };

      // Stationary vehicles retain their position and odometer.
      if (loc.gpsStatus !== 'On Route') {
        return {
          ...v,
          telemetryLocation: {
            ...loc,
            lastUpdated: nowIso,
          },
        };
      }

      const rad = (loc.headingDeg * Math.PI) / 180;
      const step = 0.0065;

      const nextLat = Math.max(
        12.70,
        Math.min(13.24, loc.lat + Math.cos(rad) * step)
      );

      const nextLng = Math.max(
        77.40,
        Math.min(77.88, loc.lng + Math.sin(rad) * step)
      );

      const bounceHeading =
        nextLat <= 12.71 ||
          nextLat >= 13.23 ||
          nextLng <= 77.41 ||
          nextLng >= 77.87
          ? (loc.headingDeg + 180) % 360
          : (loc.headingDeg + (Math.random() * 14 - 7) + 360) % 360;

      const nextSpeed = Math.max(
        36,
        Math.min(74, Math.round(loc.speedKmh + (Math.random() * 10 - 5)))
      );

      return {
        ...v,
        odometer: v.odometer + Math.round(nextSpeed * 0.08),
        telemetryLocation: {
          ...loc,
          lat: Math.round(nextLat * 10000) / 10000,
          lng: Math.round(nextLng * 10000) / 10000,
          headingDeg: Math.round(bounceHeading),
          speedKmh: nextSpeed,
          lastUpdated: nowIso,
        },
      };
    });

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      for (const vehicle of updatedVehicles) {
        await client.query(
          `UPDATE vehicles
           SET odometer = $2,
               telemetry_location = $3::jsonb
           WHERE id = $1`,
          [
            vehicle.id,
            vehicle.odometer,
            JSON.stringify(vehicle.telemetryLocation),
          ]
        );
      }

      await client.query('COMMIT');

      // Update memory only after every database update succeeds.
      this.vehicles = updatedVehicles;

      return cloneData(this.vehicles);
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

}

export const fleetService = new FleetService();
