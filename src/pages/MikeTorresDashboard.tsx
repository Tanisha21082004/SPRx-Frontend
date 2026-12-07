import DashboardLayout, { type CommandCard } from "@/components/DashboardLayout";

const COMMAND_CARDS: readonly CommandCard[] = [
  {
    title: "My Work Items",
    description:
      "Start with prioritized assignments and move each exception toward a documented resolution.",
    eyebrow: "Assigned work",
    icon: "clipboard",
    tone: "primary",
  },
  {
    title: "NDC Mapping Queue",
    description:
      "Review unresolved product mappings and route uncertain records for the right intervention.",
    eyebrow: "Mapping review",
    icon: "data-lineage",
    tone: "warning",
  },
  {
    title: "Batch Processing Queue",
    description:
      "Track operational batches, investigate processing exceptions, and preserve processing flow.",
    eyebrow: "Processing status",
    icon: "flows",
    tone: "success",
  },
  {
    title: "AI Remediation Assistant",
    description:
      "Use guided context to understand an exception and accelerate a compliant remediation path.",
    eyebrow: "Assisted resolution",
    icon: "predictive-analysis",
    tone: "critical",
  },
];

export default function MikeTorresDashboard(): React.ReactElement {
  return (
    <DashboardLayout
      sectionLabel="Operations & exception resolution"
      heading="Mike Torres Dashboard"
      description="A prioritized operations workspace for resolving mapping exceptions, maintaining batch flow, and accelerating remediation."
      cards={COMMAND_CARDS}
      spotlight={{
        label: "Next best action",
        title: "Resolve the right exception first",
        description:
          "Open the Mike Torres Workshop to work from live queue priority, inspect record context, and document remediation.",
        icon: "automatic-updates",
      }}
      secondaryPanel={{
        label: "Operations coverage",
        title: "Focused execution",
        items: [
          "Prioritized personal work queue",
          "NDC mapping exception management",
          "Batch monitoring and AI-assisted remediation",
        ],
      }}
    />
  );
}
