import type { RequestManager } from "../request-manager";
import { type ContractResponse, PERSON_TYPES, type PersonType } from "../types";
import { validateContractResponse } from "../validation";

export class ContractsApi {
  constructor(private requests: RequestManager) {}

  /** Fetch the terms & conditions markdown for a contract type. */
  async get(type: PersonType): Promise<ContractResponse> {
    if (!PERSON_TYPES.includes(type)) {
      throw new Error(
        `Contract type is required. Must be one of: ${PERSON_TYPES.join(", ")}.`,
      );
    }
    const response = await this.requests.get("api/contracts", {
      searchParams: new URLSearchParams({ type }),
      cacheKey: `contracts:${type}`,
    });
    return validateContractResponse(response);
  }
}
