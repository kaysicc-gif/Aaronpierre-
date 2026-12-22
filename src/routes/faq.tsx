import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { getSite } from "@/lib/club/rpc";

export const Route = createFileRoute("/faq")({ component: FaqPage });

function FaqPage() {
  const [items, setItems] = useState<{ id: string; question: string; answer: string }[]>([]);
  useEffect(() => {
    getSite().then((site) => setItems(site.faqs)).catch(() => setItems([]));
  }, []);
  return (
    <Shell>
      <div className="wrap max-w-3xl py-14">
        <p className="kicker">FAQ</p>
        <h1 className="mt-3 text-5xl">Straight answers.</h1>
        <div className="mt-8 divide-y divide-line">
          {items.map((item) => (
            <details key={item.id} className="py-4">
              <summary className="cursor-pointer text-lg">{item.question}</summary>
              <p className="mt-3 whitespace-pre-wrap text-muted">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </Shell>
  );
}
