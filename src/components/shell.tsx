import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { SignedIn, SignedOut, UserButton } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getAccessFlags } from "@/lib/club/rpc";

const LINKS = [
  { to: "/membership", label: "Membership" },
  { to: "/gallery", label: "Photographs" },
  { to: "/faq", label: "FAQ" },
  { to: "/about", label: "About" },
  { to: "/contact", label: "Contact" },
] as const;

export function Shell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { user } = useCurrentUserState();
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    if (!user) return;
    getAccessFlags()
      .then((flags) => setAdmin(flags.isAdmin))
      .catch(() => setAdmin(false));
  }, [user?.id]);

  return (
    <div className="min-h-screen bg-bg text-fg">
      <header className="sticky top-0 z-20 border-b border-line/80 bg-bg/90 backdrop-blur">
        <div className="wrap flex items-center justify-between gap-4 py-3">
          <Link to="/" className="font-display text-lg leading-none">
            Aaron Pierre
            <span className="block text-[0.62rem] tracking-[0.22em] text-gold uppercase">Fan Club</span>
          </Link>
          <nav className="hidden items-center gap-5 text-sm text-muted lg:flex">
            {LINKS.map((item) => (
              <Link key={item.to} to={item.to} className="hover:text-fg">
                {item.label}
              </Link>
            ))}
            <SignedIn>
              <Link to="/dashboard" className="hover:text-fg">
                Desk
              </Link>
              {admin ? (
                <Link to="/admin" className="text-gold hover:text-fg">
                  Admin
                </Link>
              ) : null}
            </SignedIn>
          </nav>
          <div className="flex items-center gap-2">
            <SignedOut>
              <Link to="/login" search={{ next: "/dashboard" }} className="btn btn-line hidden sm:inline-flex">
                Sign in
              </Link>
            </SignedOut>
            <SignedIn>
              <UserButton />
            </SignedIn>
            <button type="button" className="btn btn-line px-3 lg:hidden" aria-label="Menu" onClick={() => setOpen((v) => !v)}>
              {open ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
        {open ? (
          <div className="wrap flex flex-col gap-3 pb-4 lg:hidden">
            {LINKS.map((item) => (
              <Link key={item.to} to={item.to} onClick={() => setOpen(false)}>
                {item.label}
              </Link>
            ))}
            <SignedIn>
              <Link to="/dashboard" onClick={() => setOpen(false)}>Member desk</Link>
              {admin ? <Link to="/admin" onClick={() => setOpen(false)} className="text-gold">Admin desk</Link> : null}
            </SignedIn>
            <SignedOut>
              <Link to="/login" search={{ next: "/dashboard" }} onClick={() => setOpen(false)}>Sign in</Link>
              <Link to="/register" search={{ next: "/dashboard" }} onClick={() => setOpen(false)}>Create account</Link>
            </SignedOut>
          </div>
        ) : null}
      </header>
      <main>{children}</main>
      <footer className="mt-20 border-t border-line">
        <div className="wrap grid gap-6 py-10 text-sm text-muted sm:grid-cols-3">
          <p>Independent fan community; not affiliated with or endorsed by Aaron Pierre or his representatives. Membership does not provide personal access to the actor. Payments activate only after the payment provider confirms them.</p>
          <div className="flex flex-col gap-2">
            <Link to="/terms">Terms</Link>
            <Link to="/privacy">Privacy</Link>
            <Link to="/refunds">Refunds</Link>
          </div>
          <div className="flex flex-col gap-2">
            <Link to="/faq">FAQ</Link>
            <Link to="/contact">Support</Link>
            <Link to="/admin/login">Administrator</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function errText(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "object" && error && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message) return message;
  }
  return "Something went wrong.";
}
