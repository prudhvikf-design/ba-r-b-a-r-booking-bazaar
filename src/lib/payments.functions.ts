import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Razorpay online payments (cards, UPI, net banking, wallets).
 * Switched off until RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are set in Vercel.
 * The secret never leaves the server; payments are confirmed only after the
 * signature check below.
 */
function keys() {
  const id = process.env["RAZORPAY_KEY_ID"];
  const secret = process.env["RAZORPAY_KEY_SECRET"];
  return id && secret ? { id, secret } : null;
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export const onlinePaymentsEnabled = createServerFn({ method: "GET" }).handler(async () => ({
  enabled: keys() !== null,
}));

const bookingInput = z.object({ bookingId: z.string().uuid() });

/** Creates a Razorpay order for the signed-in customer's own unpaid booking. */
export const createPaymentOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof bookingInput>) => bookingInput.parse(input))
  .handler(async ({ data, context }) => {
    const k = keys();
    if (!k) throw new Error("Online payment is not switched on yet.");
    const db = await admin();
    const { data: b, error } = await db
      .from("bookings")
      .select("id, customer_id, salon_id, price_paise, status, booking_code, payments(status)")
      .eq("id", data.bookingId)
      .maybeSingle();
    if (error || !b || b.customer_id !== context.userId) throw new Error("Booking not found");
    if (b.status === "cancelled" || b.status === "no_show") throw new Error("This booking can't be paid");
    if (b.payments?.status === "paid") throw new Error("Already paid");

    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${Buffer.from(`${k.id}:${k.secret}`).toString("base64")}`,
      },
      body: JSON.stringify({
        amount: b.price_paise,
        currency: "INR",
        receipt: b.booking_code ?? b.id.slice(0, 30),
        notes: { booking_id: b.id },
      }),
    });
    const order = (await res.json()) as { id?: string; error?: { description?: string } };
    if (!res.ok || !order.id) throw new Error(order.error?.description ?? "Could not start payment");

    const { error: upErr } = await db.from("payments").upsert(
      {
        booking_id: b.id,
        customer_id: b.customer_id,
        salon_id: b.salon_id,
        method: "online",
        status: "pending",
        amount_paise: b.price_paise,
        provider: "razorpay",
        provider_reference: order.id,
      },
      { onConflict: "booking_id" },
    );
    if (upErr) throw new Error(upErr.message);
    return { orderId: order.id, keyId: k.id, amountPaise: b.price_paise };
  });

const verifyInput = z.object({
  bookingId: z.string().uuid(),
  orderId: z.string().min(5).max(80),
  paymentId: z.string().min(5).max(80),
  signature: z.string().min(10).max(200),
});

/** Confirms a Razorpay payment by checking its signature, then marks the booking paid. */
export const verifyPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof verifyInput>) => verifyInput.parse(input))
  .handler(async ({ data, context }) => {
    const k = keys();
    if (!k) throw new Error("Online payment is not switched on yet.");
    const { createHmac, timingSafeEqual } = await import("node:crypto");
    const expected = createHmac("sha256", k.secret).update(`${data.orderId}|${data.paymentId}`).digest("hex");
    const a = Buffer.from(expected);
    const b = Buffer.from(data.signature);
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new Error("Payment could not be verified");

    const db = await admin();
    const { data: pay, error } = await db
      .from("payments")
      .select("id, booking_id, customer_id, provider_reference")
      .eq("booking_id", data.bookingId)
      .maybeSingle();
    if (error || !pay || pay.customer_id !== context.userId || pay.provider_reference !== data.orderId) {
      throw new Error("Payment not found");
    }
    const { error: upErr } = await db
      .from("payments")
      .update({ status: "paid", paid_at: new Date().toISOString(), provider_reference: data.paymentId })
      .eq("id", pay.id);
    if (upErr) throw new Error(upErr.message);
    await db
      .from("bookings")
      .update({ payment_method: "online" })
      .eq("id", data.bookingId);
    return { ok: true };
  });
