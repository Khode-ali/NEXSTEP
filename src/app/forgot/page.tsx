import { AuthShell, ForgotForm } from "@/components/auth-form";
export default function Page() {
  return <AuthShell title="Forgot password" subtitle="Request a single-use reset link (valid 1 hour)."><ForgotForm /></AuthShell>;
}
