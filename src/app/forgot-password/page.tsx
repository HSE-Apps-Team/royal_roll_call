import AuthShell from "../login/authShell";
import ForgotForm from "./forgotForm";

export const metadata = { title: "Forgot Password · Royal Roll Call" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell>
      <p className="auth-eyebrow">Coaches and other staff</p>
      <h1 className="auth-title">Forgot Your Password?</h1>
      <p className="auth-subtitle">
        Enter the email you sign in with and we&apos;ll send a link to choose a new password. HSE staff and students sign
        in with Microsoft instead.
      </p>
      <ForgotForm />
    </AuthShell>
  );
}
