import { describe, expect, it } from "vitest";

import { useStubServer } from "./helpers";

const stub = useStubServer();

describe("adoptionFees.list", () => {
  it("returns the fee rules with v3 keys", async () => {
    const fees = [
      {
        species: "dog",
        attribute_type: "age",
        attribute_value: "senior",
        adjustment: 150,
      },
      {
        species: "dog",
        attribute_type: "health",
        attribute_value: "poor",
        adjustment: 50,
      },
      {
        species: "dog",
        attribute_type: "health",
        attribute_value: "great",
        adjustment: 0,
      },
      {
        species: "cat",
        attribute_type: "sex",
        attribute_value: "female",
        adjustment: 10,
      },
      {
        species: "cat",
        attribute_type: "size",
        attribute_value: "x_large",
        adjustment: 20,
      },
    ];
    stub.handler = () => ({ body: { fees } });

    expect(await stub.client().adoptionFees.list()).toEqual(fees);
    expect(stub.requests[0].path).toBe("/api/adoption-fees");
  });

  it.each([
    [
      { attribute_type: "gender", attribute_value: "male" },
      "fees[0].attribute_type must be one of: age, health, sex, size",
    ],
    [
      { attribute_type: "health", attribute_value: "sick" },
      "fees[0].attribute_value must be one of: poor, good, great.",
    ],
    [
      { attribute_type: "age", attribute_value: "youngest" },
      "fees[0].attribute_value must be one of: baby",
    ],
    [{ adjustment: "5" }, "fees[0].adjustment must be a number."],
  ])("rejects a malformed rule %o", async (overrides, message) => {
    stub.handler = () => ({
      body: {
        fees: [
          {
            species: "dog",
            attribute_type: "age",
            attribute_value: "adult",
            adjustment: 100,
            ...overrides,
          },
        ],
      },
    });

    await expect(stub.client().adoptionFees.list()).rejects.toThrow(message);
  });
});

describe("contracts.get", () => {
  it.each(["adopter", "foster", "surrender", "volunteer"] as const)(
    "fetches the %s contract",
    async (type) => {
      stub.handler = () => ({
        body: { type, content: "# Terms", updated_at: null },
      });

      const contract = await stub.client().contracts.get(type);

      expect(stub.requests[0].path).toBe("/api/contracts");
      expect(stub.requests[0].query.get("type")).toBe(type);
      expect(contract.content).toBe("# Terms");
    },
  );

  it("rejects an unknown type", async () => {
    await expect(
      stub.client().contracts.get("partner" as never),
    ).rejects.toThrow(`contracts.get type "partner" isn't one of`);
    expect(stub.requests).toHaveLength(0);
  });
});
