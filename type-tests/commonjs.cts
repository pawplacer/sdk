import {
  PawPlacerApiError,
  PawPlacerClient,
  PERSON_TYPES,
  type PersonInput,
  type PersonType,
} from "pawplacer-sdk";

const pawplacer = new PawPlacerClient({ apiKey: "test-api-key" });
const adopter: PersonInput = { type: "adopter", name: "Jane" };
const isApiError = (error: unknown) => error instanceof PawPlacerApiError;
const personTypes: readonly PersonType[] = PERSON_TYPES;

void [pawplacer, adopter, isApiError, personTypes];
