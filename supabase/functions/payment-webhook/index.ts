// Edge function: payment-webhook
// Tap POSTs the charge result here (we pass this URL as post.url when we
// create the charge). This is the ONLY place a booking becomes paid or failed.
//
// 1. Check the "hashstring" header: HMAC-SHA256 of the charge's key fields,
//    signed with our Tap secret key. A fake request can't produce it.
// 2. Find the booking by the charge id we saved (and the order reference).
// 3. awaiting_payment -> paid (CAPTURED) or failed (anything else).
//    Bookings in any other state are left alone, so a late or repeated
//    webhook can't change a finished booking.
//
// Deployed with --no-verify-jwt: Tap has no Supabase login. The hash check
// is what keeps strangers out.
import { createClient } from "npm:@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// Decimal places Tap uses when building the hash string.
const DECIMALS: Record<string, number> = { KWD: 3, BHD: 3, OMR: 3, JOD: 3 };

async function hmacHex(key: string, message: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sameText(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);

  const tapKey = Deno.env.get("TAP_SECRET_KEY");
  if (!tapKey) return json({ error: "TAP_SECRET_KEY is not set" }, 500);

  let charge: any;
  try {
    charge = await req.json();
  } catch {
    return json({ error: "Body must be JSON" }, 400);
  }
  if (charge?.object !== "charge" || !charge?.id) return json({ error: "Not a Tap charge" }, 400);

  // ---- 1. verify the signature ----
  const currency = String(charge.currency ?? "");
  const amount = Number(charge.amount ?? 0).toFixed(DECIMALS[currency] ?? 2);
  const toHash =
    "x_id" + charge.id +
    "x_amount" + amount +
    "x_currency" + currency +
    "x_gateway_reference" + (charge.reference?.gateway ?? "") +
    "x_payment_reference" + (charge.reference?.payment ?? "") +
    "x_status" + charge.status +
    "x_created" + (charge.transaction?.created ?? "");
  const expected = await hmacHex(tapKey, toHash);
  const received = (req.headers.get("hashstring") ?? "").toLowerCase();
  if (!received || !sameText(expected, received)) {
    console.warn("Rejected webhook with a bad hashstring for", charge.id);
    return json({ error: "Bad signature" }, 401);
  }

  // ---- 2. find the booking ----
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: booking, error } = await admin
    .from("bookings")
    .select("id, payment_status, amount_kwd")
    .eq("tap_charge_id", charge.id)
    .maybeSingle();
  if (error) return json({ error: error.message }, 500);
  if (!booking) {
    console.warn("No booking for charge", charge.id, "order", charge.reference?.order);
    return json({ ok: true, note: "unknown charge, ignored" }); // 200 so Tap stops retrying
  }
  if (String(booking.id) !== String(charge.reference?.order ?? booking.id)) {
    return json({ error: "Order reference does not match this charge" }, 400);
  }

  // ---- 3. move the state ----
  const paid = charge.status === "CAPTURED" &&
    currency === "KWD" && Number(charge.amount).toFixed(3) === Number(booking.amount_kwd).toFixed(3);
  const next = paid ? "paid" : "failed";

  const { data: moved, error: upErr } = await admin
    .from("bookings")
    .update({ payment_status: next, payment_updated_at: new Date().toISOString() })
    .eq("id", booking.id)
    .eq("payment_status", "awaiting_payment") // only from awaiting_payment
    .select("id");
  if (upErr) return json({ error: upErr.message }, 500);

  console.log(`Booking ${booking.id}: Tap ${charge.status} ->`, moved?.length ? next : `unchanged (${booking.payment_status})`);
  return json({ ok: true, booking_id: booking.id, status: moved?.length ? next : booking.payment_status });
});
