import type { Osdk } from "@osdk/client";
import {
  SprxAppointment,
  SprxCounselingSession,
  SprxFillHistory,
  SprxOpportunity,
  SprxPrescription,
  SprxWorkItem,
} from "@ac-healthcare-login-page/sdk";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type FillEventRow,
  type OpportunityRow,
  type PrescriptionRow,
  type SessionRow,
  type WorkItemRow,
  parseOpportunityValue30Day,
  sortWorkItems,
  toDateOnly,
} from "./clinicianModel";
import { osdk } from "./ontologyClient";

export const OPPORTUNITIES_KEY = ["sprx", "opportunities"] as const;
export const SESSIONS_KEY = ["sprx", "sessions"] as const;
export const WORK_ITEMS_KEY = ["sprx", "work-items"] as const;

const QUERY_DEFAULTS = { retry: false, refetchOnWindowFocus: false } as const;

/* ------------------------------ mapping ------------------------------ */

export function toOpportunityRow(o: Osdk.Instance<SprxOpportunity>): OpportunityRow {
  return {
    opportunityId: o.opportunityId ?? String(o.$primaryKey),
    appointmentId: o.appointmentId ?? null,
    firstName: o.firstName ?? null,
    lastName: o.lastName ?? null,
    mrn: o.mrn ?? null,
    age: o.age ?? null,
    sex: o.sex ?? null,
    dateOfBirth: toDateOnly(o.dateOfBirth),
    appointmentDate: toDateOnly(o.appointmentDate),
    appointmentTime: o.appointmentTime ?? null,
    department: o.department ?? null,
    providerName: o.providerName ?? null,
    appointmentType: o.appointmentType ?? null,
    conversionStatus: o.conversionStatus ?? null,
    likelihoodScore: o.likelihoodScore ?? null,
    primaryBarrier: o.primaryBarrier ?? null,
    scoreRationale: o.scoreRational ?? null,
    barrierRationale: o.barrierRational ?? null,
    patientProfileSummary: o.patientProfileSummary ?? null,
    primaryPayerName: o.primaryPayerName ?? null,
    insuranceType: o.insuranceType ?? null,
    incomeBracket: o.incomeBracket ?? null,
    medianHouseholdIncome: o.medianHouseholdIncome ?? null,
    city: o.addressCity ?? null,
    state: o.addressState ?? null,
    zipCode: o.zipCode ?? null,
    fillGapsLast90Days: o.fillGapsLast90Days ?? null,
    opportunityValue30Day: parseOpportunityValue30Day(o.prescriptionJson),
    programs: (o.programs ?? [])
      .map((program) => program.programSummary)
      .filter((summary): summary is string => summary != null && summary !== ""),
  };
}

function toSessionRow(s: Osdk.Instance<SprxCounselingSession>): SessionRow {
  return {
    counselingId: String(s.$primaryKey),
    opportunityId: s.opportunityId ?? null,
    mrn: s.mrn ?? null,
    outcome: s.outcome ?? null,
    counselingDate: toDateOnly(s.counselingDate),
    startedAt: s.sessionStartTimestamp ?? null,
    clinicianName: s.clinicianName ?? null,
    department: s.department ?? null,
    drugCounseled: s.drugCounseled ?? null,
    declineReason: s.declineReason ?? null,
    lapseReason: s.lapseReason ?? null,
    durationMinutes: s.sessionDurationMinutes ?? null,
    programRecommendationsJson: s.programRecommendationsJson ?? null,
    turns: (s.conversationTurnsArray ?? []).map((turn) => ({
      question: turn.question ?? null,
      response: turn.responce ?? null,
    })),
  };
}

function toPrescriptionRow(p: Osdk.Instance<SprxPrescription>): PrescriptionRow {
  return {
    prescriptionId: String(p.$primaryKey),
    drugName: p.drugName ?? null,
    drugBrand: p.drugBrand ?? null,
    dosage: p.dosage ?? null,
    daysSupply: p.daysSupply ?? null,
    refillsRemaining: p.refillsRemaining ?? null,
    lastFillDate: toDateOnly(p.lastFillDate),
    nextFillDue: toDateOnly(p.nextFillDue),
    status: p.prescriptionStatus ?? null,
    prescriberName: p.prescriberName ?? null,
    pharmacyName: p.pharmacyName ?? null,
    pharmacyType: p.pharmacyType ?? null,
    isMailOrder: p.isMailOrder ?? null,
    ndcCode: p.ndcCode ?? null,
    copayAmount: p.copayAmount ?? null,
    monthlyWac: p.monthlyWac ?? null,
  };
}

function toFillEventRow(f: Osdk.Instance<SprxFillHistory>): FillEventRow {
  return {
    fillId: String(f.$primaryKey),
    prescriptionId: f.prescriptionId ?? null,
    fillDate: toDateOnly(f.fillDate),
    drugName: f.drugName ?? null,
    daysSupply: f.daysSupply ?? null,
    gapDays: f.gapDays ?? null,
    copayPaid: f.copayPaid ?? null,
    pharmacyName: f.pharmacyName ?? null,
    pharmacyType: f.pharmacyType ?? null,
  };
}

/* ------------------------------ queries ------------------------------ */

/** Re-reads one opportunity (used after an action changes it). */
export async function fetchOpportunityRow(opportunityId: string): Promise<OpportunityRow> {
  return toOpportunityRow(await osdk(SprxOpportunity).fetchOne(opportunityId));
}

/** All reads use the signed-in user's token, so Foundry object permissions apply. */
export function useOpportunities() {
  return useQuery({
    queryKey: OPPORTUNITIES_KEY,
    queryFn: async (): Promise<OpportunityRow[]> => {
      const rows: OpportunityRow[] = [];
      for await (const opportunity of osdk(SprxOpportunity).asyncIter()) {
        rows.push(toOpportunityRow(opportunity));
      }
      return rows;
    },
    ...QUERY_DEFAULTS,
  });
}

/** All Work Items, newest first. Invalidated after a successful Opt-in so the new item appears. */
export function useWorkItems() {
  return useQuery({
    queryKey: WORK_ITEMS_KEY,
    queryFn: async (): Promise<WorkItemRow[]> => {
      const rows: WorkItemRow[] = [];
      for await (const item of osdk(SprxWorkItem).asyncIter({
        $select: ["uniqueId", "opportunityId", "dateCreated", "action1", "action2", "status"],
      })) {
        rows.push({
          uniqueId: item.uniqueId ?? String(item.$primaryKey),
          opportunityId: item.opportunityId ?? null,
          dateCreated: item.dateCreated ?? null,
          action1: item.action1 ?? null,
          action2: item.action2 ?? null,
          status: item.status ?? null,
        });
      }
      return sortWorkItems(rows);
    },
    ...QUERY_DEFAULTS,
  });
}

export function useSessions() {
  return useQuery({
    queryKey: SESSIONS_KEY,
    queryFn: async (): Promise<SessionRow[]> => {
      const rows: SessionRow[] = [];
      for await (const session of osdk(SprxCounselingSession).asyncIter()) {
        rows.push(toSessionRow(session));
      }
      return rows;
    },
    ...QUERY_DEFAULTS,
  });
}

export function usePatientSessions(mrn: number | null) {
  return useQuery({
    queryKey: [...SESSIONS_KEY, "patient", mrn],
    enabled: mrn != null,
    queryFn: async (): Promise<SessionRow[]> => {
      const rows: SessionRow[] = [];
      for await (const session of osdk(SprxCounselingSession)
        .where({ mrn: mrn as number })
        .asyncIter()) {
        rows.push(toSessionRow(session));
      }
      return rows;
    },
    ...QUERY_DEFAULTS,
  });
}

export function usePatientPrescriptions(mrn: number | null) {
  return useQuery({
    queryKey: ["sprx", "prescriptions", mrn],
    enabled: mrn != null,
    queryFn: async (): Promise<PrescriptionRow[]> => {
      const page = await osdk(SprxPrescription)
        .where({ mrn: mrn as number })
        .fetchPage({ $pageSize: 100 });
      return page.data.map(toPrescriptionRow);
    },
    ...QUERY_DEFAULTS,
  });
}

export function useFillEvents(mrn: number | null) {
  return useQuery({
    queryKey: ["sprx", "fill-events", mrn],
    enabled: mrn != null,
    queryFn: async (): Promise<FillEventRow[]> => {
      const rows: FillEventRow[] = [];
      for await (const fill of osdk(SprxFillHistory)
        .where({ mrn: mrn as number })
        .asyncIter()) {
        rows.push(toFillEventRow(fill));
      }
      return rows;
    },
    ...QUERY_DEFAULTS,
  });
}

/** The appointment linked to an opportunity carries the drug being converted. */
export function useAppointmentDrug(appointmentId: string | null) {
  return useQuery({
    queryKey: ["sprx", "appointment", appointmentId],
    enabled: appointmentId != null,
    queryFn: async (): Promise<string | null> => {
      const appointment = await osdk(SprxAppointment).fetchOne(appointmentId as string);
      return appointment.drugForConversion ?? null;
    },
    ...QUERY_DEFAULTS,
  });
}

/** Writes new values for one opportunity into the shared cache so every page shows them at once. */
export function usePatchOpportunity() {
  const queryClient = useQueryClient();
  return (opportunityId: string, patch: Partial<OpportunityRow>): void => {
    queryClient.setQueryData<OpportunityRow[]>(OPPORTUNITIES_KEY, (current) =>
      current?.map((row) => (row.opportunityId === opportunityId ? { ...row, ...patch } : row)),
    );
    // Re-read from the ontology once edits have had time to propagate.
    setTimeout(() => void queryClient.invalidateQueries({ queryKey: OPPORTUNITIES_KEY }), 5000);
  };
}
