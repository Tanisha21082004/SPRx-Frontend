# Website Owner access

## Approved identities

The website's trusted Foundry-login email allowlist in `src/auth/roleMapping.ts` maps both of these
identities to `340B_CommandCenter_Owner` and `/owner`:

- tanisha.prajapati21@outlook.com (existing Owner, retained)
- shivamvc@outlook.com (Shivam Chhowala)

Matching is exact after case/whitespace normalization. Similar emails, aliases and unknown accounts
remain unauthorized. The role is selected from the authenticated Foundry identity; no client-supplied
role selector or URL parameter grants Owner privileges.

The Owner role uses the existing Owner route and application/dashboards access rules. No other
person's role, session ownership check, financial data or patient workflow was changed. Server-side
actions still receive the actual current user ID for authorization and audit attribution.

## Independent Foundry permissions

This website role does not clone another user's global Foundry permissions. Project/resource roles,
organization/marking access, property/row policies, deployed-app audience and server action submission
criteria still apply. Compliance Admin group membership and group administration are separate:
being able to manage a group does not imply membership in it. Future removal of group membership does
not itself remove an explicit website email entry; revoke the mapping and action permission as well.

At setup review, Shivam already had effective Owner access to the core SPRx Apps, Ontology and Raw
DataSource projects. No Compass roles or markings were added, removed or bypassed by this code update.

## Validation action restriction

Bulk Convert Patients and Bulk Close External Fills have separate server-side submission criteria
that were restricted to the original Owner user ID. Adding the website email does not override them.
The requested action-authorization proposal was not created because a new Ontology branch was
explicitly declined. Until an authorized administrator updates those rules, Shivam may enter the
Owner workspace but those two approvals can still be denied by the server.

To enable both approved Owners without a new branch, use the permitted main editing workflow in
Ontology Manager for each action and change only the original-Owner condition to allow either
approved user ID. Retain the required organization access, explicit human confirmation, all evidence
checks, current-user audit attribution and existing function versions. Do not simply remove the Owner
restriction. The application code change alone must not be reported as equivalent global access.

## Verification

Role-mapping regression tests include both Owners, whitespace/case normalization, rejection of
lookalike emails, and unchanged authorization for other roles. Build, lint and the complete test suite
must pass before publishing. End-to-end testing should use Shivam's own signed-in browser session,
not shared credentials, impersonation or replay of patient transactions.
