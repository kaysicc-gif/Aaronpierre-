import { useEffect, useState } from "react";
import { Shell, errText } from "@/components/shell";
import { getSite } from "@/lib/club/rpc";

export function ProsePage({ contentKey, title }: { contentKey: string; title: string }) {
  const [body, setBody] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    getSite()
      .then((site) => setBody(site.content[contentKey]?.body ?? ""))
      .catch((caught) => setError(errText(caught)));
  }, [contentKey]);
  return (
    <Shell>
      <article className="wrap max-w-3xl py-14">
        <h1 className="text-5xl">{title}</h1>
        {error ? <p className="mt-4 text-danger">{error}</p> : null}
        {body === null ? <p className="mt-6 text-muted">Loading…</p> : <div className="mt-6 grid gap-4 whitespace-pre-wrap text-muted">{body}</div>}
      </article>
    </Shell>
  );
}
