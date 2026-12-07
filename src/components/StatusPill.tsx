import { statusTone } from "@/sprx/clinicianPresentation";

/** Soft coloured status pill used by the Clinician Dashboard tables and patient panel. */
export default function StatusPill({
  status,
}: {
  status: string | null | undefined;
}): React.ReactElement {
  const label = status != null && status.trim() !== "" ? status : "—";
  return <span className={`cd-status cd-status--${statusTone(status)}`}>{label}</span>;
}
