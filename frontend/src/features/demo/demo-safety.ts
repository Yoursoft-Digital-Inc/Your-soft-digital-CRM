import { toast } from "@/hooks/use-toast";

export const BLOCKED_MESSAGE = "This action is disabled in demo mode. Start a free trial to use it with your real customers.";

export function isDemoPath(pathname: string): boolean {
  return pathname === "/demo" || pathname.startsWith("/demo/");
}

export function showDemoBlockedToast(title = "Demo mode") {
  toast({
    title,
    description: BLOCKED_MESSAGE,
    variant: "destructive",
  });
}
