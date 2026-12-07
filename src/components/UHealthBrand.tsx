import "./UHealthBrand.css";
import { UHealthLogo } from "./UHealthLogo";

/** Canonical UHealth header lockup; keep geometry and typography identical across both apps. */
export function UHealthBrand(): React.ReactElement {
  return (
    <div className="uhealth-brand">
      <span className="uhealth-brand__mark" aria-hidden="true">
        <UHealthLogo size={36} />
      </span>
      <span className="uhealth-brand__copy">
        <strong>UHealth</strong>
        <small>Specialty Pharmacy</small>
      </span>
    </div>
  );
}
