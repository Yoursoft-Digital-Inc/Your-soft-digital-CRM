import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, CreditCard } from "lucide-react";

export default function PaymentResult() {
  const [params] = useSearchParams();
  const cancelled = params.get("checkout") === "cancelled";
  return (
    <main className="flex min-h-dvh flex-col bg-[#F8FAFC] text-[#0F172A]">
      <header className="border-b border-[#E2E8F0] bg-white px-6 py-5">
        <Link to="/" className="text-lg font-semibold">ZODO Roofing CRM</Link>
      </header>
      <section className="mx-auto w-full max-w-xl flex-1 px-6 py-16 sm:py-24" aria-labelledby="payment-result-title">
        <CreditCard className="mb-5 text-[#6c5ce7]" size={32} aria-hidden="true" />
        <h1 id="payment-result-title" className="text-2xl font-semibold">{cancelled ? "Checkout cancelled" : "Check your payment confirmation"}</h1>
        <p className="mt-4 text-base leading-7 text-[#475569]">
          {cancelled
            ? "You left checkout before completing this attempt. You can return to the payment link in your invoice email."
            : "Your contractor's invoice is updated after Stripe confirms the payment. Returning to this page does not confirm that a payment succeeded."}
        </p>
        <p className="mt-4 text-sm leading-6 text-[#475569]">
          Check your Stripe receipt or contact your contractor before trying again if you are unsure whether you were charged.
        </p>
        <Link to="/" className="mt-8 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#6c5ce7]"><ArrowLeft size={16} />ZODO Roofing CRM</Link>
      </section>
    </main>
  );
}
