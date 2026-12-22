import { UUID_PATTERN } from "./input";
import { isRecord } from "./internal";
import { PERSON_TYPES, type PlacementField } from "./types";

const RECLAIM_TYPES: readonly string[] = ["owner", ...PERSON_TYPES, "donor"];
const OWNER_FIELDS = ["name", "email", "phone", "type"];
const NESTED_FIELDS = ["application", "pets", "surrender_pet_items", "pet_ids"];
const CONTACT_STATUSES: Partial<Record<PlacementField, readonly string[]>> = {
  adopter: ["pending", "active"],
  foster: ["training", "active"],
};

function isEmail(email: string): boolean {
  const value = email.trim();
  const local = value.split("@", 1)[0];
  return (
    value.length <= 254 &&
    local.length <= 64 &&
    !/[()<>:,;"\\[\]]/u.test(local) &&
    /^[^\s\p{Cc}@.]+(?:\.[^\s\p{Cc}@.]+)*@(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+\p{L}{2,}$/u.test(
      value,
    )
  );
}

/**
 * Checks a contact before you send it, and returns what to fix by field. An
 * empty object means it passed. The API still checks saved people, your
 * workspace's own fields, and foster capacity.
 */
export function placementContactErrors(
  field: PlacementField,
  contact: unknown,
): Partial<Record<string, string>> {
  if (!isRecord(contact)) return { name: "requires a contact object." };
  const errors: Record<string, string> = {};
  const { type, id, name, email, phone, status, capacity } = contact;
  if (field === "reclaim_owner") {
    if (
      type != null &&
      (typeof type !== "string" || !RECLAIM_TYPES.includes(type))
    ) {
      errors.type =
        "must be owner, adopter, foster, volunteer, surrender or donor.";
    }
  } else if ("type" in contact && type !== field) {
    errors.type = `must be ${field}. You can omit type here.`;
  }

  if ("id" in contact) {
    if (typeof id !== "string" || !UUID_PATTERN.test(id)) {
      errors.id = "must be a UUID.";
    } else if (
      Object.keys(contact).some((key) => key !== "id" && key !== "type")
    ) {
      errors.id = "selects an existing person. Leave out new contact details.";
    }
    return errors;
  }
  if (type === "donor") {
    errors.id = "is required for a donor.";
    return errors;
  }

  if (
    typeof name !== "string" ||
    !/\p{L}/u.test(name) ||
    /\p{Cc}/u.test(name)
  ) {
    errors.name = "must contain a letter and no control characters.";
  }
  if (field === "adopter" || (email != null && email !== "")) {
    if (typeof email !== "string" || !isEmail(email)) {
      errors.email = "must be a valid email address such as kai@example.org.";
    }
  }
  if (field === "reclaim_owner" && (type ?? "owner") === "owner") {
    const extra = Object.keys(contact).find(
      (key) => !OWNER_FIELDS.includes(key),
    );
    if (extra) {
      errors[extra] = "isn't an owner field. Send name, email or phone.";
    } else if (phone != null && typeof phone !== "string") {
      errors.phone = "must be text.";
    }
    return errors;
  }

  for (const key of NESTED_FIELDS) {
    if (key in contact) errors[key] = "isn't a contact field.";
  }
  const statuses = CONTACT_STATUSES[field];
  if (statuses && status != null && !statuses.some((s) => s === status)) {
    errors.status = `must be ${statuses.join(" or ")}.`;
  }
  if (
    (field === "foster" || type === "foster") &&
    capacity != null &&
    (!Number.isInteger(capacity) || Number(capacity) < 0)
  ) {
    errors.capacity = "must be a whole number of 0 or more.";
  }
  return errors;
}
