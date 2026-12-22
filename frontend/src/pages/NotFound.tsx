import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { SearchX } from "lucide-react";
import { getAccessToken } from "@/features/auth/lib/auth-storage";
import { getDefaultAuthorizedRoute } from "@/lib/access-control";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.warn("404: Unknown route", location.pathname);
  }, [location.pathname]);

  // Signed-in users go back into the app, not to the marketing page.
  const signedIn = Boolean(getAccessToken());
  const homePath = signedIn ? getDefaultAuthorizedRoute() : "/";

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6" data-testid="not-found-page">
      <div className="w-full max-w-lg rounded-lg border border-border bg-card p-8 text-center shadow-lg">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-md bg-primary-soft text-primary"><SearchX aria-hidden /></div>
        <p className="mt-5 text-sm font-bold uppercase tracking-[0.12em] text-primary">404 error</p>
        <h1 className="mt-2 text-3xl font-bold text-foreground">This page does not exist</h1>
        <p className="mt-3 text-muted-foreground">The link may be outdated or the address mistyped. Check the URL, or use the button below to get back on track.</p>
        <Link to={homePath} className="mt-6 inline-flex h-10 items-center justify-center rounded-md bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary">
          {signedIn ? "Back to the app" : "Return home"}
        </Link>
      </div>
    </main>
  );
};

export default NotFound;
