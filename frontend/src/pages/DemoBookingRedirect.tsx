import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const BOOKING_URL = "https://www.zodo.ca/book-demo/";
const FORWARDED_PARAMS = ["request", "utm_source", "utm_medium", "utm_campaign"];

export default function DemoBookingRedirect() {
  const { search } = useLocation();

  useEffect(() => {
    const destination = new URL(BOOKING_URL);
    const source = new URLSearchParams(search);

    for (const key of FORWARDED_PARAMS) {
      const value = source.get(key);
      if (value) destination.searchParams.set(key, value);
    }

    destination.searchParams.set("interest", "roofing");
    window.location.replace(destination.href);
  }, [search]);

  return <p role="status">Opening demo scheduling...</p>;
}
