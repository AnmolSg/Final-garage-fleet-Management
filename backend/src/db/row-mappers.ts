const NUMERIC_FIELDS = new Set([
  "taxRatePercent",
  "nextInvoiceSequence",
  "quantityOnHand",
  "minimumStock",
  "purchaseCost",
  "sellingPrice",
  "defaultLabourCharge",
  "defaultQuantity",
  "odometer",
  "engineRunningHours",
  "manufacturingYear",
  "labourCharges",
  "additionalServiceCharges",
  "discountAmount",
  "estimatedQuantity",
  "actualQuantity",
  "unitPrice",
  "quantity",
  "lineTotal",
  "previousQuantity",
  "quantityDelta",
  "updatedQuantity",
  "materialsSubtotal",
  "taxAmount",
  "finalPayableAmount",
  "amountPaid",
  "taxRatePercent",
  "odometerReading",
  "estimatedMaterials",
]);

function toCamelCase(value: string): string {
  return value.replace(/_([a-z])/g, (_, letter: string) =>
    letter.toUpperCase()
  );
}

function mapValue(value: unknown, fieldName?: string): unknown {
  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    return value.map((item) => mapValue(item));
  }

  if (value !== null && typeof value === "object") {
    const mapped: Record<string, unknown> = {};

    for (const [key, nestedValue] of Object.entries(value)) {
      const camelKey = toCamelCase(key);
      mapped[camelKey] = mapValue(nestedValue, camelKey);
    }

    return mapped;
  }

  if (
    typeof value === "string" &&
    fieldName &&
    NUMERIC_FIELDS.has(fieldName) &&
    value.trim() !== ""
  ) {
    const numericValue = Number(value);

    if (Number.isFinite(numericValue)) {
      return numericValue;
    }
  }

  return value;
}

export function mapDatabaseRow<T>(row: unknown): T {
  return mapValue(row) as T;
}

export function mapDatabaseRows<T>(rows: unknown[]): T[] {
  return rows.map((row) => mapDatabaseRow<T>(row));
}
