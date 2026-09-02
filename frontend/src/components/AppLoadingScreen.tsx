type AppLoadingScreenProps = {
  variant?: "public" | "workspace";
  label?: string;
};

const SkeletonBar = ({ className = "" }: { className?: string }) => (
  <div aria-hidden="true" className={`animate-pulse rounded-md bg-[#E9EAF2] ${className}`} />
);

export function AppLoadingScreen({
  variant = "workspace",
  label = "Loading page",
}: AppLoadingScreenProps) {
  if (variant === "public") {
    return (
      <div
        className="min-h-screen bg-white text-[#111827]"
        data-testid="route-loading-skeleton"
        role="status"
        aria-label={label}
      >
        <span className="sr-only">{label}</span>
        <header className="flex h-[72px] items-center justify-between border-b border-[#E8E9F0] px-5 sm:px-8 lg:px-16">
          <img src="/assets/zodo-logo.png" alt="ZODO" className="h-8 w-auto" />
          <div className="hidden items-center gap-7 md:flex" aria-hidden="true">
            <SkeletonBar className="h-3 w-16" />
            <SkeletonBar className="h-3 w-20" />
            <SkeletonBar className="h-3 w-16" />
            <SkeletonBar className="h-3 w-20" />
          </div>
          <SkeletonBar className="h-10 w-24" />
        </header>
        <main className="mx-auto grid min-h-[calc(100vh-72px)] max-w-[1440px] content-center gap-10 px-5 py-12 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(420px,0.9fr)] lg:px-16">
          <div className="space-y-5">
            <SkeletonBar className="h-5 w-36" />
            <SkeletonBar className="h-12 w-full max-w-[620px] sm:h-16" />
            <SkeletonBar className="h-12 w-4/5 max-w-[520px] sm:h-16" />
            <SkeletonBar className="h-4 w-full max-w-[560px]" />
            <SkeletonBar className="h-4 w-3/4 max-w-[440px]" />
            <div className="flex gap-3 pt-3">
              <SkeletonBar className="h-11 w-32" />
              <SkeletonBar className="h-11 w-28" />
            </div>
          </div>
          <div className="hidden aspect-[4/3] rounded-md border border-[#E8E9F0] bg-[#F6F6FA] p-5 lg:block">
            <SkeletonBar className="h-full w-full" />
          </div>
        </main>
      </div>
    );
  }

  return (
    <div
      className="min-h-[calc(100vh-64px)] bg-[#F7F7FB] p-4 sm:p-6 lg:p-8"
      data-testid="route-loading-skeleton"
      role="status"
      aria-label={label}
    >
      <span className="sr-only">{label}</span>
      <div className="mx-auto max-w-[1500px] space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-3">
            <SkeletonBar className="h-4 w-28" />
            <SkeletonBar className="h-9 w-52 sm:w-64" />
          </div>
          <SkeletonBar className="h-10 w-28" />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="rounded-md border border-[#E4E4EE] bg-white p-4 sm:p-5">
              <SkeletonBar className="h-3 w-20" />
              <SkeletonBar className="mt-4 h-8 w-16" />
              <SkeletonBar className="mt-5 h-2 w-full" />
            </div>
          ))}
        </div>
        <div className="rounded-md border border-[#E4E4EE] bg-white p-4 sm:p-6">
          <div className="mb-6 flex justify-between gap-4">
            <SkeletonBar className="h-7 w-40" />
            <SkeletonBar className="h-9 w-28" />
          </div>
          <div className="space-y-4">
            {Array.from({ length: 6 }).map((_, index) => (
              <SkeletonBar key={index} className="h-12 w-full" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
