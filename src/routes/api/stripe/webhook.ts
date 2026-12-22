import { createFileRoute } from "@tanstack/react-router";
import { activateFromStripeEvent, markStripeRefund } from "@/lib/club/rpc";

export const Route = createFileRoute("/api/stripe/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env.STRIPE_WEBHOOK_SECRET;
        const key = process.env.STRIPE_SECRET_KEY;
        if (!secret || !key) return new Response("Stripe webhook is not configured.", { status: 503 });
        const signature = request.headers.get("stripe-signature");
        if (!signature) return new Response("Missing signature.", { status: 400 });
        const { default: Stripe } = await import("stripe");
        const stripe = new Stripe(key);
        let event;
        try {
          event = stripe.webhooks.constructEvent(await request.text(), signature, secret);
        } catch {
          return new Response("Invalid signature.", { status: 400 });
        }
        if (event.type === "checkout.session.completed") {
          const session = event.data.object;
          const paymentId = session.metadata?.paymentId;
          if (session.payment_status === "paid" && paymentId) {
            const intent =
              typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
            await activateFromStripeEvent(paymentId, session.amount_total, intent);
          }
        }
        if (event.type === "charge.refunded") {
          const intent = event.data.object.payment_intent;
          if (typeof intent === "string") await markStripeRefund(intent);
        }
        return new Response("ok");
      },
    },
  },
});
