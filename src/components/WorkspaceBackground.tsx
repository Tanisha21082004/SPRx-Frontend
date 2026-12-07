import { workspaceBackground } from "@/assets/backgrounds";

/** Bundled design asset: no media API, token lookup, effect, or background loading query. */
export default function WorkspaceBackground(): React.ReactElement {
  return (
    <img
      className="launcher-background-photo"
      src={workspaceBackground}
      alt=""
      aria-hidden="true"
      loading="eager"
      decoding="async"
    />
  );
}
