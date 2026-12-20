import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CreditCard } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatINR } from "@/lib/format";
import { errorMessage } from "@/lib/errors";
import { createPaymentOrder, onlinePaymentsEnabled, verifyPayment } from "@/lib/payments.functions";

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayCtor = new (opts: Record<string, unknown>) => { open: () => void };

function loadCheckout(): Promise<RazorpayCtor> {
  const w = window as unknown as { Razorpay?: RazorpayCtor };
  if (w.Razorpay) return Promise.resolve(w.Razorpay);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => (w.Razorpay ? resolve(w.Razorpay) : reject(new Error("Payment window failed to load")));
    s.onerror = () => reject(new Error("Payment window failed to load"));
    document.body.appendChild(s);
  });
}

/** "Pay online" with Razorpay. Hidden until online payments are switched on. */
export function PayOnline({
  bookingId,
  amountPaise,
  salonName,
  phone,
}: {
  bookingId: string;
  amountPaise: number;
  salonName: string;
  phone?: string | null | undefined;
}) {
  const qc = useQueryClient();
  const enabled = useQuery({
    queryKey: ["payments-enabled"],
    staleTime: 10 * 60_000,
    queryFn: () => onlinePaymentsEnabled(),
  });
  const pay = useMutation({
    mutationFn: async () => {
      const [order, Razorpay] = await Promise.all([
        createPaymentOrder({ data: { bookingId } }),
        loadCheckout(),
      ]);
      await new Promise<void>((resolve, reject) => {
        const rz = new Razorpay({
          key: order.keyId,
          order_id: order.orderId,
          amount: order.amountPaise,
          currency: "INR",
          name: "BaRbaR",
          description: salonName,
          prefill: phone ? { contact: phone } : {},
          theme: { color: "#0b6bcb" },
          handler: async (r: RazorpayResponse) => {
            try {
              await verifyPayment({
                data: {
                  bookingId,
                  orderId: r.razorpay_order_id,
                  paymentId: r.razorpay_payment_id,
                  signature: r.razorpay_signature,
                },
              });
              resolve();
            } catch (e) {
              reject(e);
            }
          },
          modal: { ondismiss: () => reject(new Error("Payment cancelled")) },
        });
        rz.open();
      });
    },
    onSuccess: () => {
      toast.success("Payment successful");
      qc.invalidateQueries({ queryKey: ["booking", bookingId] });
      qc.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (!enabled.data?.enabled) return null;
  return (
    <div className="mt-6 rounded-xl border border-border bg-card p-5">
      <p className="font-semibold">Pay {formatINR(amountPaise)} online</p>
      <p className="mt-1 text-sm text-muted-foreground">Card, UPI, net banking or wallet, via Razorpay.</p>
      <Button variant="hero" className="mt-3" disabled={pay.isPending} onClick={() => pay.mutate()}>
        <CreditCard /> {pay.isPending ? "Opening…" : "Pay online"}
      </Button>
    </div>
  );
}
