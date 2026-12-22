// Edge function: initiate-payment
// The browser sends { "booking_id": 12 } with the customer's login token.
// We create a Tap charge (hosted payment page), set the booking to
// 'awaiting_payment', and return { "url": "<Tap payment page>" }.
//
// Secrets used (names only, values live in Supabase → Edge Functions → Secrets):
//   TAP_SECRET_KEY            Tap sandbox secret key (sk_test_...)
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY  (provided by Supabase)
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SITE_URL = "https://expense-tracker-zeta-nine-89.vercel.app";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Use POST" }, 405);

  const tapKey = Deno.env.get("TAP_SECRET_KEY");
  if (!tapKey) return reply({ error: "The TAP_SECRET_KEY secret is not set in Supabase" }, 500);

  const url = Deno.env.get("SUPABASE_URL")!;
  // As the customer: RLS makes sure they can only load their own booking.
  const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  // As the server: the only role allowed to change payment_status.
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  let bookingId: number;
  try {
    bookingId = Number((await req.json()).booking_id);
  } catch {
    return reply({ error: "Send JSON like {\"booking_id\": 1}" }, 400);
  }
  if (!Number.isInteger(bookingId)) return reply({ error: "booking_id must be a number" }, 400);

  const { data: booking, error } = await asUser
    .from("bookings")
    .select("id, user_id, user_email, customer_name, amount_kwd, payment_status, services(name)")
    .eq("id", bookingId)
    .maybeSingle();
  if (error) return reply({ error: error.message }, 400);
  if (!booking) return reply({ error: "Booking not found" }, 404);
  if (booking.payment_status !== "pending") {
    return reply({ error: `This booking is ${booking.payment_status}, it can't be paid again` }, 409);
  }

  const webhookUrl = `${url}/functions/v1/payment-webhook`;
  const tapRes = await fetch("https://api.tap.company/v2/charges", {
    method: "POST",
    headers: { Authorization: `Bearer ${tapKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: Number(booking.amount_kwd),
      currency: "KWD",
      customer_initiated: true,
      threeDSecure: true,
      save_card: false,
      description: `Booking #${booking.id}: ${(booking as any).services?.name ?? "service"}`,
      metadata: { booking_id: String(booking.id) },
      reference: { transaction: `booking-${booking.id}-${Date.now()}`, order: String(booking.id) },
      customer: { first_name: booking.customer_name, email: booking.user_email },
      source: { id: "src_all" },
      post: { url: webhookUrl },                                // Tap calls this with the result
      redirect: { url: `${SITE_URL}/?booking=${booking.id}#bookings` }, // only navigates, never writes
    }),
  });
  const charge = await tapRes.json().catch(() => ({}));
  if (!tapRes.ok || !charge?.transaction?.url) {
    const why = charge?.errors?.[0]?.description ?? charge?.message ?? `Tap answered ${tapRes.status}`;
    return reply({ error: `Could not start the payment: ${why}` }, 502);
  }

  // pending -> awaiting_payment (only if it's still pending)
  const { data: moved, error: upErr } = await admin
    .from("bookings")
    .update({
      payment_status: "awaiting_payment",
      tap_charge_id: charge.id,
      payment_started_at: new Date().toISOString(),
      payment_updated_at: new Date().toISOString(),
    })
    .eq("id", booking.id)
    .eq("payment_status", "pending")
    .select("id");
  if (upErr) return reply({ error: upErr.message }, 500);
  if (!moved?.length) return reply({ error: "This booking was already being paid" }, 409);

  return reply({ url: charge.transaction.url });
});
