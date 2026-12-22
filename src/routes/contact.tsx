import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SignedIn, SignedOut } from "@/lib/auth/gates";
import { Shell, errText } from "@/components/shell";
import { getSite, sendSupport } from "@/lib/club/rpc";

export const Route = createFileRoute("/contact")({ component: ContactPage });

function ContactPage() {
  return (
    <Shell>
      <div className="wrap grid max-w-2xl gap-6 py-14">
        <div>
          <p className="kicker">Support</p>
          <h1 className="mt-2 text-5xl">Contact the desk</h1>
          <Note />
        </div>
        <SignedOut>
          <Link to="/login" search={{ next: "/contact" }} className="btn btn-line w-fit">Sign in to write</Link>
        </SignedOut>
        <SignedIn>
          <Form />
        </SignedIn>
      </div>
    </Shell>
  );
}

function Note() {
  const [text, setText] = useState("");
  useEffect(() => {
    getSite().then((site) => setText(site.content.contact_note?.body ?? "")).catch(() => undefined);
  }, []);
  return <p className="mt-3 whitespace-pre-wrap text-muted">{text}</p>;
}

function Form() {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        sendSupport({ data: { subject, body } })
          .then(() => { setMsg("Sent to the administrator queue."); setSubject(""); setBody(""); })
          .catch((caught) => setError(errText(caught)));
      }}
    >
      <input className="field" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} required />
      <textarea className="field" placeholder="Message" value={body} onChange={(e) => setBody(e.target.value)} required />
      <button className="btn btn-gold w-fit" type="submit">Send</button>
      {msg ? <p className="text-ok">{msg}</p> : null}
      {error ? <p className="text-danger">{error}</p> : null}
    </form>
  );
}
