import { type PublicOauthClient, createPublicOauthClient } from "@osdk/oauth";

function getMetaTagContent(tagName: string): string {
  const elements = document.querySelectorAll(`meta[name="${tagName}"]`);
  const element = elements.item(elements.length - 1);
  const value = element ? element.getAttribute("content") : null;
  if (value == null || value === "") {
    throw new Error(`Meta tag ${tagName} not found or empty`);
  }
  if (value.match(/%.+%/)) {
    throw new Error(
      `Meta tag ${tagName} contains placeholder value. Please add ${value.replace(
        /%/g,
        "",
      )} to your .env files`,
    );
  }
  return value;
}

export const foundryUrl = getMetaTagContent("osdk-foundryUrl");
const clientId = getMetaTagContent("osdk-clientId");
const redirectUrl = getMetaTagContent("osdk-redirectUrl");

// Background images are approved bundled design assets and require no media API scope.
// The Validation assistant uses the same published Chatbot Studio agent with
// server-side conversations. Developer Console must allow these AIP API scopes.
const scopes: string[] = [
  "api:use-ontologies-read",
  "api:use-ontologies-write",
  "api:aip-agents-read",
  "api:aip-agents-write",
];

export const auth: PublicOauthClient = createPublicOauthClient(clientId, foundryUrl, redirectUrl, {
  scopes,
  tokenStorage: "sessionStorage",
});
