import { sessionBackground } from "@/assets/backgrounds";

/** Approved public design asset, rendered immediately even on the unauthenticated callback. */
export default function SessionBackground(): React.ReactElement {
  return (
    <img
      className="session-background-photo"
      src={sessionBackground}
      alt=""
      aria-hidden="true"
      loading="eager"
      decoding="async"
    />
  );
}
