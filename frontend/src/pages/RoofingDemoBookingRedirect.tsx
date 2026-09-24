import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { AppLoadingScreen } from "@/components/AppLoadingScreen";

export default function RoofingDemoBookingRedirect() {
  const { search } = useLocation();
  useEffect(() => {
    const destination = new URL("https://www.zodo.ca/book-demo/");
    const source = new URLSearchParams(search);
    for (const key of ["request", "utm_source", "utm_medium", "utm_campaign"]) {
      const value = source.get(key);
      if (value) destination.searchParams.set(key, value);
    }
    destination.searchParams.set("interest", "roofing");
    window.location.replace(destination.href);
  }, [search]);
  return <AppLoadingScreen variant="public" label="Opening demo scheduling" />;
}
