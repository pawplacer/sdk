import type { Form } from "./types";

/**
 * The text to show for a record's value: a choice's option label from the
 * form (any species' options for `breed`, `color`, and `coat_length`), list
 * items joined with ", ", and "Yes" or "No" for a boolean. A value no option
 * matches, such as one staff added, comes back as itself. Returns `null` for
 * `null`, `undefined`, and `[]`. Works with pet and person forms.
 */
export function label(form: Form, key: string, value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) {
    const items = value
      .map((item) => label(form, key, item))
      .filter((item) => item !== null);
    return items.length ? items.join(", ") : null;
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  const field = form.fields.find((candidate) => candidate.key === key);
  const options = [
    ...(field?.options ?? []),
    ...Object.values(field?.options_by_species ?? {}).flatMap(
      (list) => list ?? [],
    ),
  ];
  return (
    options.find((option) => option.value === value)?.label ?? String(value)
  );
}
