import { checkOptions, READ_OPTIONS } from "../input";
import type { Transport } from "../transport";
import type { AdoptionFeeRule, ReadOptions } from "../types";
import { validateAdoptionFees } from "../validation";

/** Your adoption fee rules. Reach it as `pawplacer.adoptionFees`. */
export class AdoptionFeesApi {
  constructor(private transport: Transport) {}

  /** The account's adoption fee rules. A pet without its own fee reads the fee these give as its `adoption_fee`. */
  async list(options?: ReadOptions): Promise<AdoptionFeeRule[]> {
    checkOptions(options, READ_OPTIONS, "adoptionFees.list");
    return this.transport.request({
      method: "GET",
      path: "/api/adoption-fees",
      parse: validateAdoptionFees,
      options,
    });
  }
}
