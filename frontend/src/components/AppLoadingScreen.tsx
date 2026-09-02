type AppLoadingScreenProps = {
  variant?: "public" | "workspace";
  label?: string;
};

const SkeletonBar = ({ className = "" }: { className?: string }) => (
  <span
    aria-hidden="true"
    className={`block animate-pulse rounded-md bg-[#E7E8EF] dark:bg-[#34324D] ${className}`}
  />
);

const PublicPreviewPanel = ({
  className,
  rows = 2,
}: {
  className: string;
  rows?: number;
}) => (
  <div
    aria-hidden="true"
    className={`absolute hidden border border-[#E0E1E8] bg-white/90 p-3 shadow-[0_12px_30px_rgba(23,23,47,0.09)] lg:block ${className}`}
  >
    <SkeletonBar className="h-2.5 w-2/5" />
    <div className="mt-3 space-y-2.5">
      {Array.from({ length: rows }).map((_, index) => (
        <SkeletonBar key={index} className={`h-4 ${index === rows - 1 ? "w-3/4" : "w-full"}`} />
      ))}
    </div>
  </div>
);

function PublicLoadingScreen({ label }: { label: string }) {
  return (
    <div
      className="grid min-h-screen grid-rows-[58px_1fr] bg-white text-[#17172F]"
      data-testid="route-loading-skeleton"
      role="status"
      aria-label={label}
    >
      <span className="sr-only">{label}</span>
      <header className="flex items-center justify-between gap-6 px-[22px] sm:px-[3.4vw]">
        <img src="/assets/zodo-logo.png" alt="ZODO" className="h-auto w-[90px] sm:w-28" />
        <div className="flex items-center gap-3 sm:gap-7" aria-hidden="true">
          <SkeletonBar className="hidden h-2.5 w-14 sm:block" />
          <SkeletonBar className="hidden h-2.5 w-16 sm:block" />
          <SkeletonBar className="hidden h-2.5 w-[72px] sm:block" />
          <SkeletonBar className="h-[34px] w-[94px]" />
        </div>
      </header>

      <main
        className="relative mx-[15px] mb-[15px] grid min-h-[calc(100svh-73px)] place-items-center overflow-hidden rounded-[20px] border border-[#C9C8C8]/80 bg-[#F6F6F6] lg:min-h-[575px] lg:rounded-[30px]"
        style={{
          backgroundImage:
            "radial-gradient(circle at center, rgba(0,0,0,0.14) 1.2px, transparent 1.2px), radial-gradient(circle at 50% 50%, rgba(76,76,76,0) 20%, rgba(255,255,255,0.8) 100%)",
          backgroundSize: "8px 8px, 100% 100%",
        }}
      >
        <PublicPreviewPanel className="left-[3%] top-12 h-28 w-[185px] rounded-[14px]" rows={2} />
        <PublicPreviewPanel className="right-[3%] top-9 h-[132px] w-[180px] rounded-[14px]" rows={3} />
        <PublicPreviewPanel className="bottom-8 left-[3%] h-[150px] w-[260px] rounded-[14px]" rows={4} />
        <PublicPreviewPanel className="bottom-7 right-[3%] h-[165px] w-[235px] rounded-[14px]" rows={5} />

        <div className="relative z-10 flex w-[calc(100vw-64px)] flex-col items-center gap-[15px] sm:w-[min(620px,72vw)] sm:gap-[18px] lg:w-[min(720px,64vw)]">
          <div className="grid h-[62px] w-[62px] place-items-center rounded-[14px] border border-[#E6E6EC] bg-white/95 shadow-[0_14px_28px_rgba(23,23,47,0.1)] sm:h-[76px] sm:w-[76px] sm:rounded-[18px]">
            <img
              src="/landing/zodofavicon512by512gg.svg"
              alt=""
              className="h-12 w-12 sm:h-[58px] sm:w-[58px]"
            />
          </div>
          <div className="grid w-full justify-items-center gap-2.5" aria-hidden="true">
            <SkeletonBar className="h-11 w-full max-w-[620px] sm:h-[58px]" />
            <SkeletonBar className="h-10 w-[78%] max-w-[460px] sm:h-[54px]" />
          </div>
          <SkeletonBar className="h-3.5 w-[76%] max-w-[390px]" />
          <SkeletonBar className="mt-1 h-[42px] w-[120px]" />
          <div className="mt-0.5 h-[46px] w-[min(440px,76vw)] rounded-[12px] border border-[#E2E3EA] bg-white/85" />
        </div>
      </main>
    </div>
  );
}

function WorkspaceLoadingScreen({ label }: { label: string }) {
  return (
    <div
      className="min-h-[calc(100vh-64px)] bg-[#F7F7FB] p-4 text-[#17172F] dark:bg-[#141326] dark:text-white sm:p-6 lg:p-[30px]"
      data-testid="route-loading-skeleton"
      role="status"
      aria-label={label}
    >
      <span className="sr-only">{label}</span>
      <div className="mx-auto max-w-[1600px]">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div className="space-y-3">
            <SkeletonBar className="h-2.5 w-[120px]" />
            <SkeletonBar className="h-8 w-[210px] sm:w-[250px]" />
          </div>
          <SkeletonBar className="h-10 w-[130px]" />
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <div
              key={index}
              className={`${index === 4 ? "hidden xl:block" : ""} h-[108px] rounded-lg border border-[#E4E4EE] bg-white p-3.5 dark:border-[#34324D] dark:bg-[#1C1B2D] sm:h-[126px] sm:p-[18px]`}
            >
              <SkeletonBar className={`h-2.5 ${index % 2 === 0 ? "w-[72px]" : "w-[86px]"}`} />
              <SkeletonBar className="mt-[18px] h-[30px] w-14" />
              <SkeletonBar className="mt-[18px] h-2 w-full" />
            </div>
          ))}
        </div>

        <div className="mt-[18px] grid grid-cols-1 gap-[18px] lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
          <div className="rounded-lg border border-[#E4E4EE] bg-white p-4 dark:border-[#34324D] dark:bg-[#1C1B2D] sm:p-5">
            <SkeletonBar className="h-[18px] w-[142px]" />
            <div className="mt-6 space-y-3">
              <SkeletonBar className="h-[42px] w-full" />
              {Array.from({ length: 4 }).map((_, index) => (
                <SkeletonBar key={index} className="h-[58px] w-full" />
              ))}
            </div>
          </div>
          <div className="hidden rounded-lg border border-[#E4E4EE] bg-white p-5 dark:border-[#34324D] dark:bg-[#1C1B2D] lg:block">
            <SkeletonBar className="h-[18px] w-[116px]" />
            <div className="mt-6 space-y-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <SkeletonBar key={index} className="h-[74px] w-full" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AppLoadingScreen({
  variant = "workspace",
  label = "Loading page",
}: AppLoadingScreenProps) {
  return variant === "public" ? (
    <PublicLoadingScreen label={label} />
  ) : (
    <WorkspaceLoadingScreen label={label} />
  );
}
