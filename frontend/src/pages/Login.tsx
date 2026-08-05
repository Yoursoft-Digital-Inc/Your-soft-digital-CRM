import { FormEvent, useState } from "react";
import {
  CheckCircle,
  ChevronDown,
  DollarSign,
  Eye,
  EyeOff,
  FileText,
  Globe2,
  HelpCircle,
  Home,
  Lock,
  Mail,
  Monitor,
  Shield,
  Star,
  Users,
} from "lucide-react";
import { motion } from "framer-motion";
import { Link, useNavigate } from "react-router-dom";

import { useToast } from "@/components/ui/use-toast";
import { login, setAuthSession } from "@/features/auth";
import {
  APP_FEATURE_IDS,
  getFeatureAccessFromTenant,
  isOnboardingRequired,
  normalizeEnabledFeatures,
  setAvailableFeatures,
  setEnabledFeatures,
  setOnboardingCompleted,
} from "@/lib/enabled-features";

const featureCards = [
  {
    label: (
      <>
        Capture & Manage
        <br />
        More Leads
      </>
    ),
    icon: Users,
    className: "from-[#3B82F6] to-[#1D4ED8]",
  },
  {
    label: (
      <>
        Create Winning
        <br />
        Estimates
      </>
    ),
    icon: FileText,
    className: "from-[#34D399] to-[#059669]",
  },
  {
    label: (
      <>
        Track Projects
        <br />
        With Ease
      </>
    ),
    icon: Monitor,
    className: "from-[#818CF8] to-[#4F46E5]",
  },
  {
    label: (
      <>
        Boost Sales &
        <br />
        Grow Revenue
      </>
    ),
    icon: DollarSign,
    className: "from-[#FB923C] to-[#EA580C]",
  },
];

const stats = [
  { value: "5,000+", label: "Happy Users", icon: Users, className: "bg-[#1E40AF]" },
  { value: "1,000+", label: "Roofing Companies", icon: Home, className: "bg-[#065F46]" },
  { value: "99.9%", label: "Uptime", icon: Shield, className: "bg-[#4C1D95]" },
];

const StarRating = () => (
  <div className="flex gap-0.5 text-[#F59E0B]" aria-label="5 star rating">
    {Array.from({ length: 5 }).map((_, index) => (
      <Star key={index} className="h-[13px] w-[13px] fill-current" />
    ))}
  </div>
);

export default function LoginPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSignIn = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();

    if (!email.trim() || !password) {
      toast({
        title: "Missing details",
        description: "Enter your email and password to continue.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await login({
        email: email.trim().toLowerCase(),
        password,
      });

      const data = response?.data as Record<string, any> | undefined;
      const accessToken = data?.tokens?.accessToken;

      if (!response?.success || !accessToken) {
        throw new Error(response?.message || "Invalid credentials.");
      }

      setAuthSession({
        accessToken,
        refreshToken: data?.tokens?.refreshToken,
        user: data?.user,
        employee: data?.employee,
        tenant: data?.tenant,
        permissions: data?.permissions,
      });

      const availableFeatures = getFeatureAccessFromTenant(data?.tenant) ?? [...APP_FEATURE_IDS];
      const enabledFeatures = normalizeEnabledFeatures((data?.tenant as any)?.enabledFeatures);
      setAvailableFeatures(availableFeatures);
      setEnabledFeatures(enabledFeatures.length > 0 ? enabledFeatures : availableFeatures);
      setOnboardingCompleted((data?.tenant as any)?.onboardingCompleted === true);

      navigate(isOnboardingRequired() ? "/onboarding" : "/dashboard", { replace: true });
    } catch (error: any) {
      toast({
        title: "Login failed",
        description: error?.response?.data?.message || error?.message || "Unable to sign in right now.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-white font-['Inter'] text-[#111827] antialiased">
      <header className="sticky top-0 z-50 flex h-[72px] items-center justify-between border-b border-[#F3F4F6] bg-white px-4 sm:px-10">
        <Link to="/" className="flex items-center gap-2.5" aria-label="ZODO home">
          <img
            src="/landing/zodofavicon512by512.svg"
            alt="Zodo Logo"
            width={150}
            height={30}
            className="h-[30px] w-[150px] object-contain"
          />
        </Link>

        <div className="hidden items-center gap-5 text-[13.5px] font-medium text-[#374151] sm:flex">
          <Link to="/contact" className="flex items-center gap-1.5 transition-colors hover:text-[#1D4ED8]">
            <HelpCircle className="h-[15px] w-[15px]" />
            Help
          </Link>
          <button type="button" className="flex items-center gap-1.5 transition-colors hover:text-[#1D4ED8]">
            <Globe2 className="h-[15px] w-[15px]" />
            EN
            <ChevronDown className="h-3 w-3" />
          </button>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1008px] flex-1 grid-cols-1 gap-0 px-4 pt-4 md:grid-cols-[minmax(0,480px)_1fr] lg:grid-cols-[555px_1fr] lg:px-0 lg:pt-5">
        <motion.section
          initial={{ opacity: 0, x: -18 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45, ease: [0.4, 0, 0.2, 1] }}
          className="relative flex flex-col overflow-hidden rounded-2xl bg-[#EEF3FB]"
        >
          <div className="flex-1 px-4 pt-5 sm:px-7 sm:pt-7">
            <div className="mb-3.5 inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#1D4ED8]">
              <Star className="h-3.5 w-3.5" />
              #1 CRM for Roofing Businesses
            </div>

            <h1 className="mb-3 text-[22px] font-extrabold leading-[1.18] tracking-[-0.035em] text-[#0F172A] sm:text-[30px]">
              Manage your roofing
              <br />
              business. <span className="text-[#1D67E8]">Close more deals.</span>
            </h1>

            <p className="mb-5 max-w-[420px] text-[13px] leading-[1.6] text-[#4B5563]">
              ZODO CRM helps roofing companies manage leads, jobs, estimates, projects, and customers — all in one place.
            </p>

            <div className="mb-5 grid grid-cols-4 gap-1.5 sm:gap-2.5">
              {featureCards.map((feature, index) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={index}
                    className="flex flex-col items-center gap-2.5 rounded-[14px] border border-[#E5E7EB] bg-white px-1.5 py-3 text-center shadow-[0_4px_6px_-1px_rgba(0,0,0,0.02)] transition duration-200 hover:-translate-y-0.5 hover:border-[#3B82F6] hover:shadow-[0_10px_20px_rgba(37,99,235,0.06)] sm:px-2.5 sm:py-[18px]"
                  >
                    <div className={`flex h-10 w-10 items-center justify-center rounded-[10px] bg-gradient-to-br sm:h-11 sm:w-11 ${feature.className}`}>
                      <Icon className="h-5 w-5 text-white sm:h-[22px] sm:w-[22px]" />
                    </div>
                    <span className="text-[10px] font-bold leading-[1.45] text-[#374151] sm:text-[11px]">{feature.label}</span>
                  </div>
                );
              })}
            </div>

            <div className="relative h-[200px] overflow-hidden sm:h-[220px]">
              <img
                src="/landing/roofing_house.jpg"
                alt="Modern roofing house illustration"
                className="h-full w-full object-cover object-[center_40%]"
                loading="lazy"
              />
              <motion.div
                animate={{ y: [0, -5, 0] }}
                transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                className="absolute bottom-4 left-4 w-[210px] rounded-[14px] bg-white px-3 py-3 shadow-[0_8px_32px_rgba(0,0,0,0.18)] sm:w-[245px] sm:px-4"
              >
                <div className="mb-1.5 font-serif text-[28px] leading-none text-[#1D4ED8]">“”</div>
                <p className="mb-2.5 text-xs leading-[1.55] text-[#374151]">
                  Since switching to ZODO, our team is more organized and we close 30% more jobs compared to last year.
                </p>
                <div className="flex items-center justify-between gap-2">
                  <img
                    src="https://placehold.co/36x36/6B7280/ffffff?text=JM"
                    alt="Jason Miller"
                    className="h-9 w-9 rounded-full object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[#111827]">Jason Miller</div>
                    <div className="text-[10.5px] text-[#6B7280]">Owner, Miller Roofing</div>
                  </div>
                  <StarRating />
                </div>
              </motion.div>
            </div>
          </div>

          <div className="flex items-center justify-around gap-1 bg-[#0B1B4D] px-3 py-4 sm:gap-2 sm:px-6 sm:py-[18px]">
            {stats.map((stat, index) => {
              const Icon = stat.icon;
              return (
                <div key={stat.label} className="contents">
                  {index > 0 ? <div className="hidden h-9 w-px bg-white/10 min-[400px]:block" /> : null}
                  <div className="flex items-center gap-2 sm:gap-3">
                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] sm:h-[42px] sm:w-[42px] ${stat.className}`}>
                      <Icon className="h-5 w-5 text-white sm:h-[22px] sm:w-[22px]" />
                    </div>
                    <div>
                      <div className="text-[15px] font-extrabold leading-[1.1] text-white sm:text-lg">{stat.value}</div>
                      <div className="text-[10px] leading-tight text-[#94A3B8] sm:text-[11px]">{stat.label}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45, delay: 0.08, ease: [0.4, 0, 0.2, 1] }}
          className="flex items-center justify-center px-0 py-6 sm:px-2 md:px-8 md:py-8 lg:px-12"
        >
          <div className="w-full max-w-[360px]">
            <h2 className="mb-1 text-2xl font-extrabold tracking-[-0.03em] text-[#0F172A]">Welcome back</h2>
            <p className="mb-7 text-sm text-[#6B7280]">Log in to your ZODO account</p>

            <form onSubmit={(event) => void handleSignIn(event)} noValidate>
              <label className="mb-1.5 block text-[13px] font-semibold text-[#374151]" htmlFor="signin-email">
                Email address
              </label>
              <div className="relative mb-[18px]">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-[#9CA3AF]" />
                <input
                  id="signin-email"
                  name="email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="alex@company.com"
                  autoComplete="email"
                  required
                  className="h-12 w-full rounded-[10px] border-[1.5px] border-[#E5E7EB] bg-white px-11 text-sm text-[#111827] outline-none transition placeholder:text-[#9CA3AF] focus:border-[#2563EB] focus:shadow-[0_0_0_3px_rgba(37,99,235,0.12)]"
                />
              </div>

              <label className="mb-1.5 block text-[13px] font-semibold text-[#374151]" htmlFor="signin-password">
                Password
              </label>
              <div className="relative mb-[18px]">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-[#9CA3AF]" />
                <input
                  id="signin-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                  className="h-12 w-full rounded-[10px] border-[1.5px] border-[#E5E7EB] bg-white px-11 text-sm text-[#111827] outline-none transition placeholder:text-[#9CA3AF] focus:border-[#2563EB] focus:shadow-[0_0_0_3px_rgba(37,99,235,0.12)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  className="absolute right-3.5 top-1/2 flex -translate-y-1/2 items-center p-1 text-[#9CA3AF] transition-colors hover:text-[#374151]"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="h-[17px] w-[17px]" /> : <Eye className="h-[17px] w-[17px]" />}
                </button>
              </div>

              <div className="mb-[22px] flex items-center justify-between">
                <label className="flex select-none items-center gap-2 text-[13.5px] text-[#374151]" htmlFor="rememberMe">
                  <input
                    id="rememberMe"
                    name="remember"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(event) => setRememberMe(event.target.checked)}
                    className="h-4 w-4 rounded border-[#D1D5DB] text-[#2563EB] accent-[#2563EB]"
                  />
                  Remember me
                </label>
                <Link to="/contact" className="text-[13.5px] font-semibold text-[#2563EB] transition-colors hover:text-[#1D4ED8]">
                  Forgot password?
                </Link>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !email.trim() || !password}
                className="mb-6 h-12 w-full rounded-[10px] bg-[#2563EB] text-[15px] font-bold tracking-[0.01em] text-white shadow-[0_2px_12px_rgba(37,99,235,0.35)] transition duration-200 hover:-translate-y-px hover:bg-[#1D4ED8] hover:shadow-[0_4px_18px_rgba(37,99,235,0.45)] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
              >
                {isSubmitting ? "Signing in..." : "Sign in"}
              </button>
            </form>

            <div className="mb-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#E5E7EB]" />
              <span className="whitespace-nowrap text-[12.5px] font-medium text-[#9CA3AF]">or continue with</span>
              <div className="h-px flex-1 bg-[#E5E7EB]" />
            </div>

            <div className="mb-5 flex flex-col gap-2.5">
              <button type="button" className="flex h-[46px] w-full items-center justify-center gap-2.5 rounded-[10px] border-[1.5px] border-[#E5E7EB] bg-white text-sm font-semibold text-[#1F2937] transition hover:-translate-y-px hover:border-[#D1D5DB] hover:bg-[#F9FAFB]">
                <svg className="h-[18px] w-[18px]" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                </svg>
                Continue with Google
              </button>
              <button type="button" className="flex h-[46px] w-full items-center justify-center gap-2.5 rounded-[10px] border-[1.5px] border-[#E5E7EB] bg-white text-sm font-semibold text-[#1F2937] transition hover:-translate-y-px hover:border-[#D1D5DB] hover:bg-[#F9FAFB]">
                <svg className="h-[18px] w-[18px]" viewBox="0 0 23 23" aria-hidden="true">
                  <rect x="1" y="1" width="10" height="10" fill="#F25022" />
                  <rect x="12" y="1" width="10" height="10" fill="#7FBA00" />
                  <rect x="1" y="12" width="10" height="10" fill="#00A4EF" />
                  <rect x="12" y="12" width="10" height="10" fill="#FFB900" />
                </svg>
                Continue with Microsoft
              </button>
              <button type="button" className="flex h-[46px] w-full items-center justify-center gap-2.5 rounded-[10px] border-[1.5px] border-[#E5E7EB] bg-white text-sm font-semibold text-[#1F2937] transition hover:-translate-y-px hover:border-[#D1D5DB] hover:bg-[#F9FAFB]">
                <svg className="h-[18px] w-[18px]" viewBox="0 0 814 1000" fill="currentColor" aria-hidden="true">
                  <path d="M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76 0-103.7 40.8-165.9 40.8s-105-43.9-150.3-108.8c-52.4-73.5-96.9-187.8-96.9-296.4 0-196.9 128.4-301.5 254.1-301.5 66.9 0 122.6 44.2 164.4 44.2 40 0 103.2-46.6 175.1-46.6 28.1 0 128.5 2.5 193.8 101.8zm-234.2-186.3c28.1-33.1 48.2-79.1 48.2-125.1 0-5.8-.6-12.2-1.9-17.3-46.2 1.9-101 30.8-133.8 67.3-25.7 28.8-49.2 74.8-49.2 121.4 0 6.4 1.3 12.8 1.9 14.7 2.5.3 6.5 1 10.4 1 40.6 0 87.4-27.2 124.4-62z" />
                </svg>
                Continue with Apple
              </button>
            </div>

            <div className="flex items-start gap-3 rounded-[10px] border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3.5">
              <CheckCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#2563EB]" />
              <div>
                <div className="mb-0.5 text-[13px] font-bold text-[#1E40AF]">Your data is secure</div>
                <div className="text-xs leading-6 text-[#3B82F6]">
                  We use industry-standard encryption to keep your data safe and private.
                </div>
              </div>
            </div>
          </div>
        </motion.section>
      </main>

      <footer className="mt-5 flex flex-col items-center justify-between gap-2.5 border-t border-[#F3F4F6] bg-white px-4 py-3.5 text-center sm:flex-row sm:px-8 sm:py-4 sm:text-left">
        <p className="text-[12.5px] text-[#6B7280]">© 2024 ZODO CRM. All rights reserved.</p>
        <nav className="flex items-center gap-1.5 text-[12.5px] text-[#6B7280]" aria-label="Legal links">
          <Link to="/privacy-policy" className="transition-colors hover:text-[#1D4ED8]">
            Privacy Policy
          </Link>
          <span className="text-[#D1D5DB]">•</span>
          <Link to="/terms-of-service" className="transition-colors hover:text-[#1D4ED8]">
            Terms of Service
          </Link>
          <span className="text-[#D1D5DB]">•</span>
          <Link to="/contact" className="transition-colors hover:text-[#1D4ED8]">
            Support
          </Link>
        </nav>
      </footer>
    </div>
  );
}
