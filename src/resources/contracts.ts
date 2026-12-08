import { assertPersonType, checkOptions, READ_OPTIONS } from "../input";
import type { Transport } from "../transport";
import type { Contract, PersonType, ReadOptions } from "../types";
import { validateContract } from "../validation";

/** The terms applicants accept. Reach it as `pawplacer.contracts`. */
export class ContractsApi {
  constructor(private transport: Transport) {}

  /** The terms an applicant of this type accepts, in Markdown. */
  async get(type: PersonType, options?: ReadOptions): Promise<Contract> {
    checkOptions(options, READ_OPTIONS, "contracts.get");
    assertPersonType(type, "contracts.get");
    return this.transport.request({
      method: "GET",
      path: "/api/contracts",
      query: new URLSearchParams({ type }),
      parse: validateContract,
      options,
    });
  }
}
