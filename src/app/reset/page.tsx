import { AuthShell, ResetForm } from "@/components/auth-form";
export default function Page() {
  return <AuthShell title="Reset password" subtitle="Choose a new password. Other sessions will be signed out."><ResetForm /></AuthShell>;
}
