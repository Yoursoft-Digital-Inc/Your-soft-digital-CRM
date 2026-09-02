import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { SearchX } from "lucide-react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.warn("404: Unknown route", location.pathname);
  }, [location.pathname]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6" data-testid="not-found-page">
      <div className="w-full max-w-lg rounded-lg border border-[#E2E8F0] bg-white p-8 text-center shadow-lg">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-md bg-[#F0EDFF] text-[#6C5CE7]"><SearchX aria-hidden /></div>
        <p className="mt-5 text-sm font-bold uppercase tracking-[0.12em] text-[#6C5CE7]">404 error</p>
        <h1 className="mt-2 text-3xl font-bold text-[#0F172A]">This page does not exist</h1>
        <p className="mt-3 text-[#64748B]">The address may be outdated or mistyped. No homepage fallback was used.</p>
        <Link to="/" className="mt-6 inline-flex h-10 items-center justify-center rounded-md bg-[#6C5CE7] px-5 font-semibold text-white hover:bg-[#5B4BD5]">
          Return home
        </Link>
      </div>
    </main>
  );
};

export default NotFound;
