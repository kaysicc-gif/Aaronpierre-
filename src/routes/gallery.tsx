import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SignedIn, SignedOut } from "@/lib/auth/gates";
import { Shell, errText } from "@/components/shell";
import { listGallery } from "@/lib/club/rpc";

export const Route = createFileRoute("/gallery")({ component: GalleryPage });

function GalleryPage() {
  return (
    <Shell>
      <div className="wrap py-14">
        <p className="kicker">Photographs</p>
        <h1 className="mt-3 text-5xl">Licensed stills</h1>
        <p className="mt-3 max-w-2xl text-muted">Nothing is shown until an administrator publishes an image they have rights to use. Silver and above see member stills. This page does not scrape publicity photos.</p>
        <SignedOut>
          <Link to="/login" search={{ next: "/gallery" }} className="btn btn-line mt-6">Sign in to view</Link>
        </SignedOut>
        <SignedIn>
          <Grid />
        </SignedIn>
      </div>
    </Shell>
  );
}

function Grid() {
  const [items, setItems] = useState<Awaited<ReturnType<typeof listGallery>>["items"]>([]);
  const [tier, setTier] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    listGallery()
      .then((result) => { setItems(result.items); setTier(result.tier); })
      .catch((caught) => setError(errText(caught)));
  }, []);
  return (
    <div className="mt-8">
      <p className="text-sm text-muted">Your tier: {tier ?? "none"}</p>
      {error ? <p className="mt-3 text-danger">{error}</p> : null}
      {items.length === 0 ? <p className="mt-6 text-muted">No licensed photographs have been published.</p> : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {items.map((item) => (
            <figure key={item.id} className="panel overflow-hidden">
              <img src={item.image_url} alt={item.title} className="aspect-[4/3] w-full object-cover" />
              <figcaption className="p-4">
                <p className="font-display text-2xl">{item.title}</p>
                <p className="text-sm text-muted">{item.caption}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}
