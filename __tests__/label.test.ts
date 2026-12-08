import { describe, expect, it } from "vitest";

import { label } from "../src/label";
import type { Form, PersonForm, PetForm } from "../src/types";
import { makeField } from "./helpers";

const petForm: PetForm = {
  workspace: { name: "Demo Rescue" },
  fields: [
    makeField({
      key: "size",
      label: "Size",
      type: "select",
      options: [
        { value: "x_small", label: "Extra Small" },
        { value: "small", label: "Small" },
      ],
    }),
    makeField({
      key: "good_with",
      label: "Good with",
      type: "multi_select",
      options: [
        { value: "kids", label: "Kids" },
        { value: "first_time_owners", label: "First-Time Owners" },
      ],
    }),
    makeField({
      key: "coat_length",
      label: "Coat length",
      type: "select",
      options_by_species: {
        dog: [{ value: "short", label: "Short" }],
        cat: [{ value: "long", label: "Long" }],
      },
    }),
    makeField({ key: "spayed", label: "Spayed/neutered", type: "boolean" }),
    makeField({ key: "age_years", label: "Age in years", type: "number" }),
  ],
};

describe("label", () => {
  it("maps a choice to its option label", () => {
    expect(label(petForm, "size", "x_small")).toBe("Extra Small");
  });

  it("maps each item of a list and joins them", () => {
    expect(label(petForm, "good_with", ["kids", "first_time_owners"])).toBe(
      "Kids, First-Time Owners",
    );
  });

  it("finds options under any species", () => {
    expect(label(petForm, "coat_length", "long")).toBe("Long");
    expect(label(petForm, "coat_length", "short")).toBe("Short");
  });

  it("keeps a value no option matches, such as one staff added", () => {
    expect(label(petForm, "good_with", ["kids", "Chickens"])).toBe(
      "Kids, Chickens",
    );
    expect(label(petForm, "favorite_toy", "Rope")).toBe("Rope");
  });

  it("says Yes or No for a boolean and gives other values as text", () => {
    expect(label(petForm, "spayed", true)).toBe("Yes");
    expect(label(petForm, "spayed", false)).toBe("No");
    expect(label(petForm, "age_years", 2)).toBe("2");
  });

  it("returns null for null, undefined, and an empty list", () => {
    expect(label(petForm, "size", null)).toBeNull();
    expect(label(petForm, "size", undefined)).toBeNull();
    expect(label(petForm, "good_with", [])).toBeNull();
  });

  it("works with a person form and with any object that has fields", () => {
    const personForm: PersonForm = {
      type: "volunteer",
      fields: [
        makeField({
          key: "skills",
          label: "Skills",
          type: "multi_select",
          options: [{ value: "dog_walking", label: "Dog walking" }],
        }),
      ],
    };
    const bare: Form = { fields: [] };

    expect(label(personForm, "skills", ["dog_walking"])).toBe("Dog walking");
    expect(label(bare, "status", "available")).toBe("available");
  });
});
