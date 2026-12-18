"use client";

import * as React from "react";

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  React.useEffect(() => {
    console.error("[GlobalError]", error);
  }, [error]);

  const digest =
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest: unknown }).digest === "string"
      ? (error as { digest: string }).digest
      : null;

  return (
    <html lang="fr">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          fontFamily:
            'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
          backgroundColor: "#fafafa",
          color: "#171717",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "420px",
            borderRadius: "16px",
            border: "1px solid #e5e5e5",
            backgroundColor: "#ffffff",
            padding: "28px 24px",
            textAlign: "center",
            boxShadow: "0 1px 3px rgba(0, 0, 0, 0.06)",
          }}
        >
          <h1
            style={{
              margin: "0 0 8px",
              fontSize: "20px",
              fontWeight: 600,
              letterSpacing: "-0.02em",
            }}
          >
            Erreur critique de l&apos;application
          </h1>
          <p
            style={{
              margin: "0 0 16px",
              fontSize: "14px",
              lineHeight: 1.5,
              color: "#525252",
            }}
          >
            Une erreur empêche l&apos;affichage normal de l&apos;application.
            Veuillez réessayer.
          </p>

          {digest && (
            <p
              style={{
                margin: "0 0 16px",
                padding: "6px 10px",
                borderRadius: "8px",
                backgroundColor: "#f5f5f5",
                fontFamily: "ui-monospace, SFMono-Regular, monospace",
                fontSize: "12px",
                color: "#525252",
              }}
            >
              Référence : {digest}
            </p>
          )}

          <button
            type="button"
            onClick={() => retry()}
            style={{
              borderRadius: "8px",
              border: "none",
              backgroundColor: "#171717",
              color: "#ffffff",
              padding: "9px 16px",
              fontSize: "14px",
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Réessayer
          </button>
        </div>
      </body>
    </html>
  );
}
