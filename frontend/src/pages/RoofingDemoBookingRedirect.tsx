import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { AppLoadingScreen } from "@/components/AppLoadingScreen";
import { MarketingNavbar } from "@/components/public-v2/MarketingNavbar";
import { PublicV2Shell } from "@/components/public-v2/PublicV2Shell";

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
    // No booking link in this copy of the app: offer the contact page instead of a build-setting message.
    return (
      <PublicV2Shell>
        <MarketingNavbar />
        <main className="flex min-h-[70vh] items-center justify-center p-6 text-center">
          <div className="max-w-md">
            <h1 className="text-3xl font-bold text-foreground">Book a demo</h1>
            <p className="mt-3 text-muted-foreground">
              Tell us about your roofing business and our team will set up a walkthrough of ZODO at a time that suits you.
            </p>
            <Link to="/contact" className="mt-6 inline-flex h-11 items-center justify-center rounded-md bg-primary px-6 font-semibold text-primary-foreground">
              Contact us to book a demo
            </Link>
          </div>
        </main>
      </PublicV2Shell>
    );
  }
  return <AppLoadingScreen variant="public" label="Opening demo scheduling" />;
}
