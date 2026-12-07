import { assertPersonType } from "../internal";
import type { RequestManager } from "../request-manager";
import type { ContractResponse, PersonType } from "../types";
import { validateContractResponse } from "../validation";

export class ContractsApi {
  constructor(private requests: RequestManager) {}

  /** Fetch the terms & conditions markdown for a contract type. */
  async get(type: PersonType): Promise<ContractResponse> {
    assertPersonType(type, "Contract");
    const response = await this.requests.get("api/contracts", {
      searchParams: new URLSearchParams({ type }),
      cacheKey: `contracts:${type}`,
    });
    return validateContractResponse(response);
  }
}
