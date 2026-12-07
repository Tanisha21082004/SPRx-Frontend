import DashboardLayout, { type CommandCard } from "@/components/DashboardLayout";

const COMMAND_CARDS: readonly CommandCard[] = [
  {
    title: "Executive KPIs",
    description:
      "Review recovery performance, exception exposure, and program health in one executive view.",
    eyebrow: "Leadership view",
    icon: "dashboard",
    tone: "primary",
  },
  {
    title: "Compliance Metrics",
    description:
      "Monitor policy controls, review readiness, and compliance signals across the program.",
    eyebrow: "Control posture",
    icon: "endorsed",
    tone: "success",
  },
  {
    title: "Savings Analytics",
    description:
      "Explore identified opportunity, realized recovery, and trends that require attention.",
    eyebrow: "Financial impact",
    icon: "timeline-line-chart",
    tone: "warning",
  },
  {
    title: "System Alert Summary",
    description:
      "Triage high-priority exceptions and understand where operational intervention is needed.",
    eyebrow: "Exception signals",
    icon: "notifications",
    tone: "critical",
  },
];

export default function SarahChenDashboard(): React.ReactElement {
  return (
    <DashboardLayout
      sectionLabel="Executive & compliance oversight"
      heading="Sarah Chen Dashboard"
      description="A focused executive workspace for protecting program integrity, measuring recovery, and resolving material compliance risk."
      cards={COMMAND_CARDS}
      spotlight={{
        label: "Executive focus",
        title: "Turn program signals into accountable action",
        description:
          "Open the Sarah Chen Workshop to investigate live metrics, assign follow-up, and review evidence at the source.",
        icon: "predictive-analysis",
      }}
      secondaryPanel={{
        label: "Oversight coverage",
        title: "Decision-ready controls",
        items: [
          "Executive recovery and savings review",
          "Compliance control monitoring",
          "High-priority system alert triage",
        ],
      }}
    />
  );
}
