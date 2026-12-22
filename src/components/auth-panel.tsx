import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { GROK_PROVIDERS, authClient, authEnabled, signIn } from "@/lib/auth/client";
import { errText } from "@/components/shell";

export function AuthPanel({ mode, next }: { mode: "login" | "register"; next: string }) {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [providerBusy, setProviderBusy] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (mode === "register" && password !== confirmPassword) {
      setError("Your passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const result = mode === "register"
        ? await authClient.signUp.email({ email: email.trim().toLowerCase(), password, name: name.trim(), callbackURL: next })
        : await authClient.signIn.email({ email: email.trim().toLowerCase(), password, callbackURL: next });
      if (result.error) {
        setError(result.error.message ?? (mode === "register" ? "Could not create your account." : "Could not sign in."));
        return;
      }
      await navigate({ to: next });
    } catch (caught) {
      setError(errText(caught));
    } finally {
      setBusy(false);
    }
  }

  async function onProvider(providerId: string) {
    setError("");
    setProviderBusy(providerId);
    try {
      await signIn(providerId, { callbackURL: next, errorCallbackURL: mode === "login" ? "/login" : "/register" });
    } catch (caught) {
      setError(errText(caught));
      setProviderBusy(null);
    }
  }

  return (
    <section className="auth-layout">
      <div className="auth-story">
        <p className="kicker">Your member account</p>
        <h1 className="mt-4 text-5xl leading-[0.98] sm:text-6xl">
          {mode === "login" ? "Good to have you back." : "Make yourself at home."}
        </h1>
        <p className="mt-5 max-w-md text-muted">
          {mode === "login"
            ? "Sign in to view your membership, updates and account details."
            : "Create your own account to keep your membership and community updates in one place."}
        </p>
        <div className="auth-promise mt-8">
          <span className="auth-promise-mark">✦</span>
          <p>One account per person. Your membership details stay in your own private member area.</p>
        </div>
      </div>

      <div className="auth-card panel">
        <div className="mb-6">
          <p className="kicker">{mode === "login" ? "Member sign in" : "New member"}</p>
          <h2 className="mt-2 text-3xl">{mode === "login" ? "Welcome back" : "Create an account"}</h2>
          <p className="mt-2 text-sm text-muted">Use an email address you can access.</p>
        </div>

        {!authEnabled ? <p className="mb-4 text-sm text-danger">Account sign-in is currently disabled.</p> : null}

        <div className="grid gap-2">
          {GROK_PROVIDERS.map((provider) => (
            <button
              key={provider.providerId}
              type="button"
              className="btn btn-line auth-provider"
              disabled={!authEnabled || busy || providerBusy !== null}
              onClick={() => void onProvider(provider.providerId)}
            >
              {providerBusy === provider.providerId ? <LoaderCircle size={17} className="animate-spin" /> : null}
              Continue with {provider.label}
            </button>
          ))}
        </div>

        <div className="auth-divider"><span>or use your email</span></div>

        <form className="grid gap-4" onSubmit={onSubmit}>
          {mode === "register" ? (
            <label className="grid gap-1.5 text-sm">
              Full name
              <input className="field" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" maxLength={80} placeholder="Your name" />
            </label>
          ) : null}
          <label className="grid gap-1.5 text-sm">
            Email address
            <input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" inputMode="email" placeholder="you@example.com" />
          </label>
          <label className="grid gap-1.5 text-sm">
            Password
            <span className="password-wrap">
              <input
                className="field"
                type={showPassword ? "text" : "password"}
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder="At least 8 characters"
              />
              <button type="button" className="password-toggle" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"}>
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>
          {mode === "register" ? (
            <label className="grid gap-1.5 text-sm">
              Confirm password
              <input className="field" type={showPassword ? "text" : "password"} minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required autoComplete="new-password" placeholder="Enter your password again" />
            </label>
          ) : null}
          {error ? <p className="auth-error" role="alert">{error}</p> : null}
          <button className="btn btn-gold mt-1 w-full" type="submit" disabled={busy || !authEnabled || providerBusy !== null}>
            {busy ? <><LoaderCircle size={17} className="animate-spin" /> Please wait…</> : mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>
        <p className="mt-5 text-center text-sm text-muted">
          {mode === "login" ? (
            <>New here? <Link to="/register" search={{ next }} className="text-gold">Create an account</Link>. <Link to="/recover" className="text-gold">Need help with your password?</Link></>
          ) : (
            <>Already registered? <Link to="/login" search={{ next }} className="text-gold">Sign in</Link>.</>
          )}
        </p>
        <p className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-muted">
          By continuing, you agree to the site's <Link to="/terms" className="text-gold">terms</Link> and <Link to="/privacy" className="text-gold">privacy notice</Link>.
        </p>
      </div>
    </section>
  );
}
