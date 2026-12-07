import { ActionTypesV2, Actions } from "@osdk/foundry.ontologies";
import type { OpportunityRow } from "./clinicianModel";
import { ONTOLOGY_RID, platformClient } from "./ontologyClient";
import { fetchOpportunityRow } from "./useClinicianData";

/**
 * Likelihood scoring and profile summaries are produced by the existing AIP Logic functions
 * ([SPRx]Conversion Likelihood Scorer and [SPRx]Patient Profile Summary). Those functions end by calling
 * the "[SPRx]Modify ..." actions themselves, and Foundry only applies a Logic function's edits when the
 * function is run from a function-backed action. The matching function-backed actions already exist as
 * "[SPRx]Generate and Save ..." but are not on the main ontology yet, so they are discovered at runtime by
 * display name. The buttons work as soon as those actions are merged; nothing is hardcoded.
 */
export type GenerationKind = "score" | "summary";

export const GENERATION_ACTION_NAMES: Record<GenerationKind, string> = {
  score: "[SPRx]Generate and Save Likelihood Score",
  summary: "[SPRx]Generate and Save Profile Summary",
};

export interface GenerationAction {
  apiName: string;
  opportunityParameterId: string;
}

export type GenerationActions = Record<GenerationKind, GenerationAction | null>;

export async function discoverGenerationActions(): Promise<GenerationActions> {
  const found: GenerationActions = { score: null, summary: null };
  let pageToken: string | undefined;

  do {
    const page = await ActionTypesV2.list(platformClient, ONTOLOGY_RID, {
      pageSize: 100,
      pageToken,
    });

    for (const action of page.data) {
      for (const kind of Object.keys(GENERATION_ACTION_NAMES) as GenerationKind[]) {
        if (action.displayName !== GENERATION_ACTION_NAMES[kind]) {
          continue;
        }
        // The only opportunity-typed parameter must be the input; otherwise do not guess.
        const opportunityParameters = Object.entries(action.parameters).filter(
          ([, parameter]) =>
            parameter.dataType.type === "object" &&
            parameter.dataType.objectApiName === "SprxOpportunity",
        );
        if (opportunityParameters.length === 1) {
          found[kind] = {
            apiName: action.apiName,
            opportunityParameterId: opportunityParameters[0][0],
          };
        }
      }
    }

    pageToken = page.nextPageToken;
  } while (pageToken != null);

  return found;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Runs the function-backed action for one opportunity, then re-reads the opportunity until the saved
 * values change (edits can take a moment to become readable) and returns the latest row.
 */
export async function runGeneration(
  kind: GenerationKind,
  action: GenerationAction,
  before: OpportunityRow,
): Promise<OpportunityRow> {
  try {
    await Actions.apply(platformClient, ONTOLOGY_RID, action.apiName, {
      parameters: { [action.opportunityParameterId]: before.opportunityId },
    });
  } catch (error) {
    const named = error as { errorName?: string; message?: string };
    const detail = [named.errorName, named.message].filter(Boolean).join(": ");
    throw new Error(
      `Running "${GENERATION_ACTION_NAMES[kind]}" failed (${detail || String(error)}).`,
    );
  }

  const changed = (row: OpportunityRow): boolean =>
    kind === "summary"
      ? row.patientProfileSummary !== before.patientProfileSummary
      : row.likelihoodScore !== before.likelihoodScore ||
        row.scoreRationale !== before.scoreRationale ||
        row.primaryBarrier !== before.primaryBarrier;

  let latest = await fetchOpportunityRow(before.opportunityId);
  for (let attempt = 0; attempt < 6 && !changed(latest); attempt += 1) {
    await sleep(1500);
    latest = await fetchOpportunityRow(before.opportunityId);
  }
  return latest;
}
