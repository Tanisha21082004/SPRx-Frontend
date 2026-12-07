import type { PropsWithChildren } from "react";
import { useQuery } from "@tanstack/react-query";
import { auth, foundryUrl } from "@/client";
import { AuthContext, type FoundryIdentity } from "./AuthContext";
import { getAuthorizedUser } from "./roleMapping";

const CURRENT_USER_QUERY_KEY = ["foundry", "current-user"] as const;
const CURRENT_USER_PATH = "/multipass/api/me";

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value != null && !Array.isArray(value);
}

function firstString(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim() !== "") {
    return value.trim();
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const stringValue = firstString(item);
      if (stringValue != null) {
        return stringValue;
      }
    }
  }

  if (isRecord(value)) {
    return firstString(value.value) ?? firstString(value.values);
  }

  return undefined;
}

function readString(record: JsonRecord, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = firstString(record[key]);
    if (value != null) {
      return value;
    }
  }

  return undefined;
}

function readAttribute(record: JsonRecord, ...keys: string[]): string | undefined {
  const attributes = record.attributes;
  if (isRecord(attributes)) {
    return readString(attributes, ...keys);
  }

  if (Array.isArray(attributes)) {
    const normalizedKeys = new Set(keys.map((key) => key.toLocaleLowerCase("en-US")));
    for (const attribute of attributes) {
      if (!isRecord(attribute)) {
        continue;
      }

      const name = readString(attribute, "name", "key", "attributeName")?.toLocaleLowerCase(
        "en-US",
      );
      if (name != null && normalizedKeys.has(name)) {
        return firstString(attribute.value) ?? firstString(attribute.values);
      }
    }
  }

  return undefined;
}

function unwrapIdentity(payload: unknown): JsonRecord {
  if (!isRecord(payload)) {
    throw new Error("Foundry returned an invalid current-user response");
  }

  for (const key of ["user", "currentUser", "principal", "identity", "userInfo", "profile"]) {
    const nestedIdentity = payload[key];
    if (isRecord(nestedIdentity)) {
      return nestedIdentity;
    }
  }

  return payload;
}

function looksLikeEmail(value: string | undefined): value is string {
  return value != null && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function toFoundryIdentity(payload: unknown): FoundryIdentity {
  const identity = unwrapIdentity(payload);
  const rawUsername = readString(
    identity,
    "username",
    "userName",
    "user_name",
    "login",
    "loginName",
    "login_name",
  );
  const email =
    readString(
      identity,
      "email",
      "userEmail",
      "user_email",
      "emailAddress",
      "email_address",
      "mail",
    ) ??
    readAttribute(
      identity,
      "email",
      "userEmail",
      "user_email",
      "emailAddress",
      "email_address",
      "mail",
    ) ??
    (looksLikeEmail(rawUsername) ? rawUsername : null);
  const id =
    readString(identity, "id", "userId", "user_id", "principalId", "principal_id") ??
    email ??
    rawUsername ??
    "current-user";
  const username = rawUsername ?? email ?? id;

  return {
    id,
    username,
    email,
    givenName: readString(identity, "givenName", "given_name", "firstName", "first_name"),
    familyName: readString(identity, "familyName", "family_name", "lastName", "last_name"),
  };
}

async function loadCurrentFoundryUser(): Promise<FoundryIdentity> {
  const token = await auth.signIn();
  const response = await fetch(new URL(CURRENT_USER_PATH, foundryUrl), {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token.access_token}`,
    },
    cache: "no-store",
    credentials: "omit",
  });

  if (!response.ok) {
    throw new Error(`Foundry identity request failed (${response.status})`);
  }

  return toFoundryIdentity(await response.json());
}

export default function FoundryUserProvider({ children }: PropsWithChildren): React.ReactElement {
  const currentUserQuery = useQuery({
    queryKey: CURRENT_USER_QUERY_KEY,
    queryFn: loadCurrentFoundryUser,
    staleTime: 5 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const foundryUser = currentUserQuery.data ?? null;
  const appUser = getAuthorizedUser(foundryUser?.email);
  const error = currentUserQuery.error instanceof Error ? currentUserQuery.error : null;

  return (
    <AuthContext.Provider
      value={{
        foundryUser,
        appUser,
        isLoading: currentUserQuery.isPending,
        error,
        retry: () => {
          void currentUserQuery.refetch();
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
