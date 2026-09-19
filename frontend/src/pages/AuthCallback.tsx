import { useEffect, useRef, useState } from "react";
import { parseTwoStepChallenge } from "@/features/auth/components/TwoStepDialog";
import { parseAuthSessionResponse } from "@/features/auth/lib/auth-session-response";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { exchangeSocialAuthCode, setAuthSession } from "@/features/auth";
import { APP_FEATURE_IDS, getFeatureAccessFromTenant, isOnboardingRequired, normalizeEnabledFeatures, setAvailableFeatures, setEnabledFeatures, setOnboardingCompleted } from "@/lib/enabled-features";

export default function AuthCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const exchange = useRef<{ code: string; request: ReturnType<typeof exchangeSocialAuthCode> } | null>(null);

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const code = fragment.get("code") || searchParams.get("code") || exchange.current?.code || "";
    if (fragment.has("code")) window.history.replaceState(null, "", window.location.pathname);
    if (!code) { setError("The social sign-in response is missing its one-time code."); return; }
    let cancelled = false;
    if (exchange.current?.code !== code) exchange.current = { code, request: exchangeSocialAuthCode(code) };
    void exchange.current.request.then((response) => {
      if (cancelled) return;
      const data = response.data as Record<string, any> | undefined;
      const challenge = response.success ? parseTwoStepChallenge(data) : null;
      if (challenge) { navigate("/login", { replace: true, state: { twoStep: challenge } }); return; }
      if (!response.success || !data?.tokens?.accessToken) throw new Error(response.message || "Social sign-in failed");
      setAuthSession(parseAuthSessionResponse(response));
      const availableFeatures = getFeatureAccessFromTenant(data.tenant) ?? [...APP_FEATURE_IDS];
      const enabledFeatures = normalizeEnabledFeatures(data.tenant?.enabledFeatures);
      setAvailableFeatures(availableFeatures);
      setEnabledFeatures(enabledFeatures.length ? enabledFeatures : availableFeatures);
      setOnboardingCompleted(data.tenant?.onboardingCompleted === true);
      navigate(isOnboardingRequired() ? "/onboarding" : "/dashboard", { replace: true });
    }).catch((callbackError: any) => { if (!cancelled) setError(callbackError?.response?.data?.message || callbackError?.message || "Social sign-in failed"); });
    return () => { cancelled = true; };
  }, [navigate, searchParams]);

  return <main className="grid min-h-screen place-items-center bg-[#F8FAFC] p-6"><div className="w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white p-8 text-center shadow-lg">{error ? <><h1 className="text-xl font-semibold text-[#0F172A]">Could not sign in</h1><p className="mt-3 text-sm text-[#64748B]" role="alert">{error}</p><Link className="mt-6 inline-block font-semibold text-[#5B4BD5]" to="/login">Return to login</Link></> : <><Loader2 className="mx-auto h-8 w-8 animate-spin text-[#6C5CE7]" /><h1 className="mt-4 text-xl font-semibold text-[#0F172A]">Completing secure sign-in</h1><p className="mt-2 text-sm text-[#64748B]">This one-time exchange will finish automatically.</p></>}</div></main>;
}
