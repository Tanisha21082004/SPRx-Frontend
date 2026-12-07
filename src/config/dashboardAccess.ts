import { ROLES } from "@/auth/roleMapping";

/** Match existing launcher access: executive SPRx data is available to Owner and Sarah only. */
export const SPRX_EXECUTIVE_ROLES = [ROLES.OWNER, ROLES.SARAH] as const;

/** Clinician Dashboard (/sprx/clinician) is available to the Owner and the SPRx Clinician role. */
export const SPRX_CLINICIAN_ROLES = [ROLES.OWNER, ROLES.CLINICIAN] as const;

/** Validation UI is Owner/Admin-only until a validator role is explicitly provisioned. */
export const SPRX_VALIDATION_ROLES = [ROLES.OWNER] as const;

/** Sarah's React executive dashboard is limited to Sarah and the Owner. */
export const SARAH_340B_ROLES = [ROLES.OWNER, ROLES.SARAH] as const;

/** Mike's React operations dashboard is limited to Mike and the Owner. */
export const MIKE_340B_ROLES = [ROLES.OWNER, ROLES.MIKE] as const;
