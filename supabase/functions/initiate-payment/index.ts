// Edge function: initiate-payment
// The browser sends { "booking_id": 12 } with the customer's login token.
// We create a Tap charge (hosted payment page), set the booking to
// 'awaiting_payment', and return { "url": "<Tap payment page>" }.
// Only the booking id comes from the browser. The amount comes from the database.
// Tapping Pay twice never creates two charges: the second tap gets the same link.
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

  // RLS: the customer can only load their own booking.
  const cols = "id, user_id, user_email, customer_name, amount_kwd, payment_status, payment_url, services(name)";
  const { data: booking, error } = await asUser.from("bookings").select(cols).eq("id", bookingId).maybeSingle();
  if (error) return reply({ error: error.message }, 400);
  if (!booking) return reply({ error: "Booking not found" }, 404);

  // Double tap: a charge already exists for this booking -> give back the same page.
  if (booking.payment_status === "awaiting_payment" && booking.payment_url) {
    return reply({ url: booking.payment_url, reused: true });
  }
  if (booking.payment_status !== "pending") {
    return reply({ error: `This booking is ${booking.payment_status}, it can't be paid again` }, 409);
  }

  // Claim the booking so only ONE request creates a Tap charge.
  // The database runs this update for one request at a time: the first wins,
  // a second tap at the same moment gets 0 rows and waits for the first.
  // (A claim older than 2 minutes with no charge is treated as stuck and can be retaken.)
  const stuckBefore = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  const { data: claimed, error: claimErr } = await admin
    .from("bookings")
    .update({ payment_started_at: new Date().toISOString() })
    .eq("id", booking.id)
    .eq("payment_status", "pending")
    .is("tap_charge_id", null)
    .or(`payment_started_at.is.null,payment_started_at.lt.${stuckBefore}`)
    .select("id");
  if (claimErr) return reply({ error: claimErr.message }, 500);

  if (!claimed?.length) {
    // Another tap is creating the charge right now: wait for its link (up to ~6 s).
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const { data: b } = await admin.from("bookings").select("payment_status, payment_url").eq("id", booking.id).single();
      if (b?.payment_url) return reply({ url: b.payment_url, reused: true });
      if (b && b.payment_status !== "pending") break;
    }
    return reply({ error: "Payment is already starting for this booking. Try again in a moment." }, 409);
  }

  const webhookUrl = `${url}/functions/v1/payment-webhook`;
  let charge: any = {};
  let tapStatus = 0;
  try {
    const tapRes = await fetch("https://api.tap.company/v2/charges", {
      method: "POST",
      headers: { Authorization: `Bearer ${tapKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        // The price comes from the database, never from the browser.
        amount: Number(booking.amount_kwd),
        currency: "KWD",
        customer_initiated: true,
        threeDSecure: true,
        save_card: false,
        description: `Booking #${booking.id}: ${(booking as any).services?.name ?? "service"}`,
        metadata: { booking_id: String(booking.id) },
        reference: { transaction: `booking-${booking.id}`, order: String(booking.id) },
        customer: { first_name: booking.customer_name, email: booking.user_email },
        source: { id: "src_all" },
        post: { url: webhookUrl },                                         // Tap calls this with the result
        redirect: { url: `${SITE_URL}/?booking=${booking.id}#bookings` },  // success URL: only navigates
      }),
    });
    tapStatus = tapRes.status;
    charge = await tapRes.json().catch(() => ({}));
  } catch (err) {
    charge = { message: (err as Error).message };
  }

  if (!charge?.id || !charge?.transaction?.url) {
    // Release the claim so the customer can try again. Status never left 'pending'.
    await admin.from("bookings").update({ payment_started_at: null }).eq("id", booking.id).eq("payment_status", "pending");
    const why = charge?.errors?.[0]?.description ?? charge?.message ?? `Tap answered ${tapStatus}`;
    return reply({ error: `Could not start the payment: ${why}` }, 502);
  }

  // pending -> awaiting_payment, with the charge id and the payment page link
  const { error: upErr } = await admin
    .from("bookings")
    .update({
      payment_status: "awaiting_payment",
      tap_charge_id: charge.id,
      payment_url: charge.transaction.url,
      payment_started_at: new Date().toISOString(),
      payment_updated_at: new Date().toISOString(),
    })
    .eq("id", booking.id)
    .eq("payment_status", "pending");
  if (upErr) return reply({ error: upErr.message }, 500);

  return reply({ url: charge.transaction.url });
});
