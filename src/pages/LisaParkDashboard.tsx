import DashboardLayout, { type CommandCard } from "@/components/DashboardLayout";

const COMMAND_CARDS: readonly CommandCard[] = [
  {
    title: "Medicaid Review Queue",
    description:
      "Prioritize Medicaid records requiring payer-focused review and capture a defensible disposition.",
    eyebrow: "Payer review",
    icon: "inbox",
    tone: "primary",
  },
  {
    title: "Compliance Review Queue",
    description:
      "Examine potential policy conflicts and move each review through the required control steps.",
    eyebrow: "Control review",
    icon: "shield",
    tone: "warning",
  },
  {
    title: "Audit Review",
    description:
      "Inspect supporting context, preserve evidence, and prepare review outcomes for audit readiness.",
    eyebrow: "Evidence readiness",
    icon: "search-template",
    tone: "success",
  },
];

export default function LisaParkDashboard(): React.ReactElement {
  return (
    <DashboardLayout
      sectionLabel="Payer & audit review"
      heading="Lisa Park Dashboard"
      description="A structured payer review workspace for resolving Medicaid questions, completing compliance review, and maintaining audit-ready evidence."
      cards={COMMAND_CARDS}
      spotlight={{
        label: "Review focus",
        title: "Build a clear, defensible review trail",
        description:
          "Open the Lisa Park Workshop to review live records, inspect supporting evidence, and record the disposition.",
        icon: "manual",
      }}
      secondaryPanel={{
        label: "Review coverage",
        title: "Evidence-led decisions",
        items: [
          "Medicaid payer review prioritization",
          "Compliance exception assessment",
          "Audit evidence and disposition review",
        ],
      }}
    />
  );
}
