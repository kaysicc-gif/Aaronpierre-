import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { GROK_PROVIDERS, authClient, authEnabled, signIn } from "@/lib/auth/client";
import { errText } from "@/components/shell";

export function AuthPanel({ mode, next }: { mode: "login" | "register"; next: string }) {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result =
        mode === "register"
          ? await authClient.signUp.email({ email, password, name, callbackURL: next })
          : await authClient.signIn.email({ email, password, callbackURL: next });
      if (result.error) {
        setError(result.error.message ?? "Could not sign in.");
        setBusy(false);
        return;
      }
      await navigate({ to: next });
    } catch (caught) {
      setError(errText(caught));
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-md gap-6 px-4 py-16">
      <div>
        <p className="kicker">{mode === "login" ? "Member sign in" : "Create account"}</p>
        <h1 className="mt-2 text-4xl">{mode === "login" ? "Welcome back." : "Join the club."}</h1>
      </div>
      {!authEnabled ? <p className="text-muted">Sign-in is disabled.</p> : null}
      <div className="grid gap-2">
        {GROK_PROVIDERS.map((provider) => (
          <button
            key={provider.providerId}
            type="button"
            className="btn btn-line w-full"
            onClick={() => signIn(provider.providerId, { callbackURL: next })}
          >
            Continue with {provider.label}
          </button>
        ))}
      </div>
      <div className="hairline" />
      <form className="grid gap-3" onSubmit={onSubmit}>
        {mode === "register" ? (
          <label className="grid gap-1 text-sm">
            Full name
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
          </label>
        ) : null}
        <label className="grid gap-1 text-sm">
          Email
          <input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label className="grid gap-1 text-sm">
          Password
          <input
            className="field"
            type="password"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />
        </label>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <button className="btn btn-gold" type="submit" disabled={busy || !authEnabled}>
          {busy ? "Working…" : mode === "login" ? "Sign in with email" : "Create account"}
        </button>
      </form>
      <p className="text-sm text-muted">
        {mode === "login" ? (
          <>
            New here? <Link to="/register" search={{ next }}>Create an account</Link>
            . Password email reset is not available — the sign-in service has no mail provider. Use Google or X, or change a password from your desk after signing in.
          </>
        ) : (
          <>
            Already registered? <Link to="/login" search={{ next }}>Sign in</Link>.
          </>
        )}
      </p>
    </div>
  );
}
