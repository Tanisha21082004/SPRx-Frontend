import { useMutation, useQuery } from "@tanstack/react-query";
import type { OpportunityRow } from "@/sprx/clinicianModel";
import {
  GENERATION_ACTION_NAMES,
  type GenerationKind,
  discoverGenerationActions,
  runGeneration,
} from "@/sprx/generation";
import { usePatchOpportunity } from "@/sprx/useClinicianData";

/**
 * generate(kind): runs the function-backed "[SPRx]Generate and Save ..." action for the selected opportunity.
 * It runs the AIP Logic function, which saves its result through the existing "[SPRx]Modify ..." action;
 * Foundry only applies a Logic function's edits when it is run from a function-backed action. The actions
 * are discovered by name and may not be on the main ontology yet.
 */
export function useAssessmentActions(row: OpportunityRow) {
  const patch = usePatchOpportunity();

  const generationActions = useQuery({
    queryKey: ["sprx", "generation-actions"],
    queryFn: discoverGenerationActions,
    staleTime: 10 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const generate = useMutation({
    mutationFn: async (kind: GenerationKind) => {
      // Look the action up again on click, so it works right after the actions are merged without a reload.
      const action = generationActions.data?.[kind] ?? (await discoverGenerationActions())[kind];
      if (action == null) {
        throw new Error(
          `"${GENERATION_ACTION_NAMES[kind]}" is not on the main ontology yet. Merge the proposal that adds it, then click again.`,
        );
      }
      return runGeneration(kind, action, row);
    },
    onSuccess: (latest) => {
      patch(row.opportunityId, latest);
      void generationActions.refetch();
    },
  });

  const unavailable = (kind: GenerationKind): boolean =>
    generationActions.isSuccess && generationActions.data[kind] == null;

  return { generationActions, generate, unavailable };
}
