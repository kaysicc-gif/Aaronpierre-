import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { RequireUser } from "@/components/guard";
import { Shell, errText } from "@/components/shell";
import { cancelMeeting, listMeetings, saveMeeting } from "@/lib/club/rpc";

export const Route = createFileRoute("/meetings")({ component: MeetingsPage });

function MeetingsPage() {
  return (
    <Shell>
      <RequireUser>
        <Meetings />
      </RequireUser>
    </Shell>
  );
}

function Meetings() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listMeetings>>>([]);
  const [windows, setWindows] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  function load() {
    listMeetings().then(setRows).catch((caught) => setError(errText(caught)));
  }
  useEffect(load, []);
  return (
    <div className="wrap grid max-w-3xl gap-6 py-12">
      <div>
        <p className="kicker">Platinum Elite</p>
        <h1 className="mt-2 text-5xl">Meeting requests</h1>
        <p className="mt-3 text-muted">An active Platinum membership can file preferred dates. Submitting this form does not book Aaron Pierre. Status stays “requested” until an administrator writes down a real arrangement.</p>
      </div>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          saveMeeting({ data: { windows, note } })
            .then(() => { setMsg("Request filed. It is not a confirmation."); setWindows(""); setNote(""); load(); })
            .catch((caught) => setError(errText(caught)));
        }}
      >
        <label className="grid gap-1 text-sm">Preferred windows<textarea className="field" value={windows} onChange={(e) => setWindows(e.target.value)} required /></label>
        <label className="grid gap-1 text-sm">Note<textarea className="field" value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <button className="btn btn-gold w-fit" type="submit">File a request</button>
      </form>
      <div className="grid gap-3">
        {rows.map((row) => (
          <article key={row.id} className="panel p-4">
            <p className="kicker">{row.status}</p>
            <p className="mt-2 whitespace-pre-wrap">{row.windows}</p>
            {row.member_note ? <p className="mt-2 text-sm text-muted">{row.member_note}</p> : null}
            {row.admin_note ? <p className="mt-2 text-sm">Administrator: {row.admin_note}</p> : null}
            {row.status === "requested" ? (
              <button type="button" className="mt-3 text-sm text-gold" onClick={() => cancelMeeting({ data: row.id }).then(load).catch((caught) => setError(errText(caught)))}>
                Cancel request
              </button>
            ) : null}
          </article>
        ))}
      </div>
      {msg ? <p className="text-ok">{msg}</p> : null}
      {error ? <p className="text-danger">{error}</p> : null}
    </div>
  );
}
