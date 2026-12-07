import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { auth } from "@/client";
import AppLoading from "@/components/AppLoading";
import AuthError from "@/components/AuthError";

export default function AuthCallback(): React.ReactElement {
  const [error, setError] = useState<Error | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    auth
      .signIn()
      .then(() => {
        if (active) {
          navigate("/", { replace: true });
        }
      })
      .catch((reason: unknown) => {
        if (!active) {
          return;
        }

        setError(reason instanceof Error ? reason : new Error("Foundry authentication failed"));
      });

    return () => {
      active = false;
    };
  }, [navigate]);

  if (error != null) {
    return (
      <AuthError
        error={error}
        onRetry={() => {
          navigate("/", { replace: true });
        }}
      />
    );
  }

  return <AppLoading message="Completing Foundry authentication…" />;
}
