import type { Metadata } from "next";
import { AuthForm } from "@/features/auth/components/auth-form";

export const metadata: Metadata = {
  title: "Créer un compte — ACCEENT Extraction",
  description: "Créez votre compte pour accéder au tableau de bord ACCEENT.",
};

export default function SignupPage() {
  return <AuthForm mode="signup" />;
}
