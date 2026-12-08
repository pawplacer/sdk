import { PawPlacerInputError } from "./errors";
import { isRecord, type JsonRecord } from "./internal";
import { PERSON_TYPES, type PersonType } from "./types";

export const MAX_TIMEOUT_MS = 2_147_483_647;

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function requireRecord(value: unknown, label: string): JsonRecord {
  if (!isRecord(value)) {
    throw new PawPlacerInputError(`${label} must be an object.`);
  }
  return value;
}

export function rejectUnknownKeys(
  record: JsonRecord,
  allowed: object,
  what: string,
  replaced: Record<string, string> = {},
): void {
  for (const key of Object.keys(record)) {
    if (Object.hasOwn(allowed, key)) continue;
    throw new PawPlacerInputError(replaced[key] ?? `Unknown ${what}: ${key}.`);
  }
}

export function wholeNumber(
  value: unknown,
  name: string,
  min: number,
  max: number,
): void {
  if (value === undefined) return;
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new PawPlacerInputError(
      `${name} must be a whole number from ${min} to ${max}.`,
    );
  }
}

export const READ_OPTIONS = { signal: true, timeout: true } as const;
export const WRITE_OPTIONS = { ...READ_OPTIONS, idempotencyKey: true } as const;

const REPLACED_OPTIONS: Record<string, string> = {
  forceRefresh: "forceRefresh is gone: every call reads from the API.",
  retry:
    "retry is gone: every write sends an idempotency key, so the SDK always retries it safely.",
};

export function checkOptions(
  options: unknown,
  allowed: object,
  method: string,
): void {
  if (options === undefined) return;
  const record = requireRecord(options, `${method} options`);
  rejectUnknownKeys(record, allowed, `${method} option`, REPLACED_OPTIONS);
  const { idempotencyKey, signal, timeout } = record;
  if (idempotencyKey !== undefined && typeof idempotencyKey !== "string") {
    throw new PawPlacerInputError(
      idempotencyKey === false
        ? "idempotencyKey: false is gone: every write sends a key, so a retry never saves twice."
        : `${method} idempotencyKey must be a string.`,
    );
  }
  if (signal !== undefined && !(signal instanceof AbortSignal)) {
    throw new PawPlacerInputError(`${method} signal must be an AbortSignal.`);
  }
  wholeNumber(timeout, `${method} timeout`, 1, MAX_TIMEOUT_MS);
}

function checkStrings(value: unknown, label: string): void {
  if (value === undefined) return;
  const items = Array.isArray(value) ? value : [value];
  if (items.some((item) => typeof item !== "string")) {
    throw new PawPlacerInputError(
      `${label} must be a string or a list of strings.`,
    );
  }
}

export function checkListParams(
  params: unknown,
  allowed: object,
  method: string,
  multiple: readonly string[],
): void {
  if (params === undefined) return;
  const record = requireRecord(params, `${method} params`);
  rejectUnknownKeys(record, allowed, `${method} param`);
  const { limit, offset, cursor, search, updatedSince } = record;
  wholeNumber(limit, `${method} limit`, 1, 100);
  wholeNumber(offset, `${method} offset`, 0, Number.MAX_SAFE_INTEGER);
  if (cursor !== undefined && typeof cursor !== "string") {
    throw new PawPlacerInputError(`${method} cursor must be a string.`);
  }
  if (cursor !== undefined && offset !== undefined) {
    throw new PawPlacerInputError(
      `${method} takes cursor or offset, not both.`,
    );
  }
  if (search !== undefined && typeof search !== "string") {
    throw new PawPlacerInputError(`${method} search must be a string.`);
  }
  const validDate =
    updatedSince instanceof Date && !Number.isNaN(updatedSince.getTime());
  if (
    updatedSince !== undefined &&
    !validDate &&
    typeof updatedSince !== "string"
  ) {
    throw new PawPlacerInputError(
      `${method} updatedSince must be a valid Date or an ISO-8601 string.`,
    );
  }
  for (const key of multiple) checkStrings(record[key], `${method} ${key}`);
}

export function isBlank(value: unknown): boolean {
  return value == null || (typeof value === "string" && value.trim() === "");
}

export function requireId(id: unknown, label: string): string {
  if (typeof id !== "string" || isBlank(id)) {
    throw new PawPlacerInputError(`${label} ID is required.`);
  }
  return id.trim();
}

export function requireFields(
  record: JsonRecord,
  fields: readonly string[],
  label: string,
): void {
  const missing = fields.filter((field) => isBlank(record[field]));
  if (missing.length) {
    throw new PawPlacerInputError(
      `${label} is missing required fields: ${missing.join(", ")}.`,
    );
  }
}

export function assertPersonType(
  type: unknown,
  label: string,
): asserts type is PersonType {
  if (!PERSON_TYPES.includes(type as PersonType)) {
    throw new PawPlacerInputError(
      type == null || type === ""
        ? `${label} type is required. Use one of: ${PERSON_TYPES.join(", ")}.`
        : `${label} type ${JSON.stringify(type)} isn't one of: ${PERSON_TYPES.join(", ")}.`,
    );
  }
}
