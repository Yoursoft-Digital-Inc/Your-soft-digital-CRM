import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { AppLoadingScreen } from "@/components/AppLoadingScreen";

// Local and test copies must not send visitors (and test bookings) to the live site:
// they use VITE_DEMO_BOOKING_URL, and a dev server without it stays put.
const DEMO_BOOKING_URL = import.meta.env.VITE_DEMO_BOOKING_URL || (import.meta.env.DEV ? "" : "https://www.zodo.ca/book-demo/");

export default function RoofingDemoBookingRedirect() {
  const { search } = useLocation();
  useEffect(() => {
    if (!DEMO_BOOKING_URL) return;
    const destination = new URL(DEMO_BOOKING_URL);
    const source = new URLSearchParams(search);
    for (const key of ["request", "utm_source", "utm_medium", "utm_campaign"]) {
      const value = source.get(key);
      if (value) destination.searchParams.set(key, value);
    }
    destination.searchParams.set("interest", "roofing");
    window.location.replace(destination.href);
  }, [search]);
  if (!DEMO_BOOKING_URL) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6 text-center">
        <p className="max-w-md text-muted-foreground">Demo booking is on the corporate site. Set VITE_DEMO_BOOKING_URL to open it from this copy of the app.</p>
      </main>
    );
  }
  return <AppLoadingScreen variant="public" label="Opening demo scheduling" />;
}
