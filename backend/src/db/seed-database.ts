import "dotenv/config";
import type { PoolClient } from "pg";
import { pool } from "../config/database.js";

import {
  INITIAL_GARAGE_CONFIG,
  INITIAL_SUPPLIERS,
  INITIAL_INVENTORY,
  INITIAL_SERVICE_TEMPLATES,
  INITIAL_STOCK_MOVEMENTS,
  INITIAL_VEHICLES,
  INITIAL_BOOKINGS,
  INITIAL_NOTIFICATIONS,
} from "../data/seedData.js";

const TABLES = [
  "garage_config",
  "suppliers",
  "inventory_items",
  "vehicles",
  "service_templates",
  "service_template_materials",
  "service_bookings",
  "invoices",
  "invoice_line_items",
  "stock_movements",
  "notifications",
] as const;

function json(value: unknown): string {
  return JSON.stringify(value ?? null);
}

function nullable(value: unknown): unknown {
  return value ?? null;
}

async function insertRows<T extends object>(
  client: PoolClient,
  table: string,
  rows: readonly T[],
  mapRow: (row: T) => Record<string, unknown>,
): Promise<void> {
  for (const row of rows) {
    const mapped = mapRow(row);
    const columns = Object.keys(mapped);
    const values = Object.values(mapped);

    const columnSql = columns.map((column) => `"${column}"`).join(", ");
    const placeholders = values.map((_, index) => `$${index + 1}`).join(", ");

    await client.query(
      `INSERT INTO "${table}" (${columnSql}) VALUES (${placeholders})`,
      values,
    );
  }
}

async function getCounts(client: PoolClient): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};

  for (const table of TABLES) {
    const result = await client.query(
      `SELECT COUNT(*)::int AS records FROM "${table}"`,
    );

    counts[table] = result.rows[0].records;
  }

  return counts;
}

async function seedDatabase(): Promise<void> {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Prevent concurrent writes while checking and initializing the database.
    await client.query(`
      LOCK TABLE
        garage_config,
        suppliers,
        inventory_items,
        vehicles,
        service_templates,
        service_template_materials,
        service_bookings,
        invoices,
        invoice_line_items,
        stock_movements,
        notifications
      IN EXCLUSIVE MODE
    `);

    const existingCounts = await getCounts(client);
    const populatedTables = Object.entries(existingCounts)
      .filter(([, count]) => count > 0)
      .map(([table, count]) => `${table}: ${count}`);

    if (populatedTables.length > 0) {
      throw new Error(
        "Seeding stopped because the database is not empty:\n" +
        populatedTables.join("\n"),
      );
    }

    console.log("Database is empty. Starting initial seed...");

    // 1. Garage configuration
    await insertRows(client, "garage_config", [INITIAL_GARAGE_CONFIG], (row) => ({
      id: row.id!,
      garage_name: row.garageName,
      tagline: row.tagline,
      address: row.address,
      phone: row.phone,
      email: row.email,
      gst_number: row.gstNumber,
      tax_enabled: row.taxEnabled,
      tax_rate_percent: row.taxRatePercent,
      currency_symbol: row.currencySymbol,
      invoice_prefix: row.invoicePrefix,
      next_invoice_sequence: row.nextInvoiceSequence,
    }));

    // 2. Suppliers
    await insertRows(client, "suppliers", INITIAL_SUPPLIERS, (row) => ({
      id: row.id,
      name: row.name,
      contact_person: row.contactPerson,
      mobile: row.mobile,
      email: row.email,
      address: row.address,
      is_active: row.isActive,
      created_at: row.createdAt,
    }));

    // 3. Inventory
    await insertRows(client, "inventory_items", INITIAL_INVENTORY, (row) => ({
      id: row.id,
      part_name: row.partName,
      sku: row.sku,
      category: row.category,
      description: row.description,
      unit: row.unit,
      quantity_on_hand: row.quantityOnHand,
      minimum_stock: row.minimumStock,
      storage_location: row.storageLocation,
      purchase_cost: row.purchaseCost,
      selling_price: row.sellingPrice,
      supplier_id: row.supplierId,
      supplier_name: row.supplierName,
      is_active: row.isActive,
      updated_at: row.updatedAt,
    }));

    // 4. Vehicles, including their nested JSON data
    await insertRows(client, "vehicles", INITIAL_VEHICLES, (row) => ({
      id: row.id,
      registration_number: row.registrationNumber,
      manufacturer: nullable(row.manufacturer),
      model: row.model,
      manufacturing_year: nullable(row.manufacturingYear),
      equipment_group: row.equipmentGroup,
      category: row.category,
      category_label: row.categoryLabel,
      image_path: row.imagePath,
      odometer: row.odometer,
      engine_running_hours: row.engineRunningHours,
      maintenance_plan: row.maintenancePlan,
      next_service_date: row.nextServiceDate,
      assigned_garage: nullable(row.assignedGarage),
      customer_name: nullable(row.customerName),
      customer_phone: nullable(row.customerPhone),
      customer_email: nullable(row.customerEmail),
      other_service_activities: row.otherServiceActivities,
      notes: nullable(row.notes),
      telemetry_location: json(row.telemetryLocation),
      maintenance_checklist: json(row.maintenanceChecklist),
      repair_checklist: json(row.repairChecklist),
      service_history: json(row.serviceHistory),
    }));

    // 5. Service templates
    await insertRows(client, "service_templates", INITIAL_SERVICE_TEMPLATES, (row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      default_labour_charge: row.defaultLabourCharge,
      is_custom: row.isCustom,
    }));

    // 6. Template materials are stored in their own table.
    const templateMaterials = INITIAL_SERVICE_TEMPLATES.flatMap((template) =>
      template.materials.map((material) => ({
        ...material,
        templateId: template.id,
      })),
    );

    await insertRows(
      client,
      "service_template_materials",
      templateMaterials,
      (row) => ({
        id: row.id,
        template_id: row.templateId,
        inventory_item_id: row.inventoryItemId,
        part_name: row.partName,
        sku: row.sku,
        unit: row.unit,
        default_quantity: row.defaultQuantity,
      }),
    );

    // 7. Bookings, including estimated, actual and additional materials.
    // These opening records do not deduct inventory.
    await insertRows(client, "service_bookings", INITIAL_BOOKINGS, (row) => ({
      id: row.id,
      booking_ref: row.bookingRef,
      vehicle_id: row.vehicleId,
      vehicle_reg: row.vehicleReg,
      vehicle_category: row.vehicleCategory,
      vehicle_model: row.vehicleModel,
      equipment_group: row.equipmentGroup,
      title: row.title,
      service_type: row.serviceType,
      service_activities: row.serviceActivities,
      workshop_location: row.workshopLocation,
      workflow_column: row.workflowColumn,
      calendar_status: row.calendarStatus,
      date: row.date,
      start_time: row.startTime,
      end_time: row.endTime,
      badge_type: row.badgeType,
      badge_date_str: row.badgeDateStr,
      is_priority: row.isPriority ?? false,
      notes: row.notes ?? "",
      customer_name: nullable(row.customerName),
      customer_phone: nullable(row.customerPhone),
      customer_email: nullable(row.customerEmail),
      estimated_materials: json(row.estimatedMaterials),
      actual_materials: json(row.actualMaterials),
      additional_materials: json(row.additionalMaterials),
      labour_charges: row.labourCharges,
      additional_service_charges: row.additionalServiceCharges,
      discount_amount: row.discountAmount,
      work_performed_description: row.workPerformedDescription ?? "",
      invoice_id: nullable(row.invoiceId),
      invoice_number: nullable(row.invoiceNumber),
      invoice_status: row.invoiceStatus ?? "none",
    }));

    // 8. Opening stock movements
    await insertRows(
      client,
      "stock_movements",
      INITIAL_STOCK_MOVEMENTS,
      (row) => ({
        id: row.id,
        transaction_code: row.transactionCode,
        inventory_item_id: row.inventoryItemId,
        part_name: row.partName,
        sku: row.sku,
        unit: row.unit,
        transaction_type: row.transactionType,
        previous_quantity: row.previousQuantity,
        quantity_delta: row.quantityDelta,
        updated_quantity: row.updatedQuantity,
        repair_job_id: nullable(row.repairJobId),
        invoice_number: nullable(row.invoiceNumber),
        supplier_id: nullable(row.supplierId),
        supplier_name: nullable(row.supplierName),
        timestamp: row.timestamp,
        performed_by: row.performedBy,
        remarks: row.remarks,
      }),
    );

    // 9 and 10. Invoices and invoice lines intentionally remain empty.

    // 11. Notifications
    await insertRows(
      client,
      "notifications",
      INITIAL_NOTIFICATIONS,
      (row) => ({
        id: row.id,
        type: row.type,
        title: row.title,
        message: row.message,
        workshop: row.workshop,
        booking_ref: nullable(row.bookingRef),
        inventory_item_id: nullable(row.inventoryItemId),
        time_ago: row.timeAgo,
        timestamp: row.timestamp,
        dismissed: row.dismissed,
      }),
    );

    const finalCounts = await getCounts(client);

    await client.query("COMMIT");

    console.log("\nInitial database seed completed successfully.");
    console.table(
      Object.entries(finalCounts).map(([table, records]) => ({
        table,
        records,
      })),
    );
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

seedDatabase().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("\nDatabase seeding failed:", message);
  process.exitCode = 1;
});
