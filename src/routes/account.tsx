import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { authClient } from "@/lib/auth/client";
import { RequireUser } from "@/components/guard";
import { Shell, errText } from "@/components/shell";
import { getMe, saveProfile } from "@/lib/club/rpc";

export const Route = createFileRoute("/account")({ component: AccountPage });

function AccountPage() {
  return (
    <Shell>
      <RequireUser>
        <Account />
      </RequireUser>
    </Shell>
  );
}

function Account() {
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [verified, setVerified] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  useEffect(() => {
    getMe().then((me) => {
      setName(me.profile?.display_name || me.name);
      setEmail(me.email);
      setVerified(me.emailVerified);
      setAvatar(me.profile?.avatar_data ?? null);
    }).catch((caught) => setError(errText(caught)));
  }, []);

  function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 80_000) {
      setError("Use a photo under 80KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setAvatar(typeof reader.result === "string" ? reader.result : null);
    reader.readAsDataURL(file);
  }

  return (
    <div className="wrap grid max-w-xl gap-8 py-12">
      <div>
        <p className="kicker">Account</p>
        <h1 className="mt-2 text-5xl">Profile</h1>
        <p className="mt-2 text-sm text-muted">{email} · {verified ? "Email marked verified" : "Email not marked verified. Verification messages are not sent from this app."}</p>
      </div>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          saveProfile({ data: { displayName: name, avatarData: avatar } })
            .then(() => setMsg("Profile saved. The card uses this name."))
            .catch((caught) => setError(errText(caught)));
        }}
      >
        <label className="grid gap-1 text-sm">
          Name on the card
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label className="grid gap-1 text-sm">
          Photo
          <input className="text-sm" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        {avatar ? <img src={avatar} alt="" className="h-20 w-20 rounded-full object-cover" /> : null}
        <button className="btn btn-gold w-fit" type="submit">Save profile</button>
      </form>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const client = authClient as typeof authClient & {
            changePassword?: (input: { currentPassword: string; newPassword: string; revokeOtherSessions: boolean }) => Promise<{ error?: { message?: string } | null }>;
          };
          if (!client.changePassword) {
            setError("Password change is only available for email accounts.");
            return;
          }
          client.changePassword({ currentPassword, newPassword, revokeOtherSessions: true })
            .then((result) => {
              if (result?.error) setError(result.error.message ?? "Could not change the password.");
              else setMsg("Password updated.");
            })
            .catch((caught) => setError(errText(caught)));
        }}
      >
        <h2 className="text-3xl">Password</h2>
        <p className="text-sm text-muted">Works for email accounts. Google and X passwords stay with those providers. <Link to="/recover" className="text-gold">Reset by email is unavailable.</Link></p>
        <input className="field" type="password" placeholder="Current password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" />
        <input className="field" type="password" minLength={8} placeholder="New password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
        <button className="btn btn-line w-fit" type="submit">Update password</button>
      </form>
      {msg ? <p className="text-ok">{msg}</p> : null}
      {error ? <p className="text-danger">{error}</p> : null}
    </div>
  );
}
