import { createClient, createPlatformClient } from "@osdk/client";
import { $ontologyRid } from "@ac-healthcare-login-page/sdk";
import { auth, foundryUrl } from "@/client";

/** Ontology SDK client: reads objects and runs published functions with the signed-in user's token. */
export const osdk = createClient(foundryUrl, $ontologyRid, auth);

/** Platform client: applies Ontology actions by API name (the generated SDK has no action bindings yet). */
export const platformClient = createPlatformClient(foundryUrl, auth);

export const ONTOLOGY_RID = $ontologyRid;
