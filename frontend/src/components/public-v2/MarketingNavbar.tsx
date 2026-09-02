import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Menu, X } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";

type NavItem =
  | { label: string; href: string; hasDropdown?: boolean }
  | { label: string; to: string; hasDropdown?: boolean };

const navItems: NavItem[] = [
  { label: "Solution", href: "/#solutions" },
  { label: "Features", href: "/#features" },
  { label: "Automation", href: "/#automation" },
  { label: "Industries", href: "/#industries", hasDropdown: true },
];

function NavLinkItem({
  item,
  onNavigate,
}: {
  item: NavItem;
  onNavigate?: () => void;
}) {
  const className =
    "flex items-center gap-1 rounded-md px-3 py-2 text-sm text-foreground/80 transition-colors hover:text-foreground";

  if ("to" in item) {
    return (
      <Link className={className} to={item.to} onClick={onNavigate}>
        {item.label}
        {item.hasDropdown ? <ChevronDown className="h-3.5 w-3.5 opacity-50" /> : null}
      </Link>
    );
  }

  return (
    <a className={className} href={item.href} onClick={onNavigate}>
      {item.label}
      {item.hasDropdown ? <ChevronDown className="h-3.5 w-3.5 opacity-50" /> : null}
    </a>
  );
}

export function MarketingNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  const closeMobile = () => setMobileOpen(false);

  return (
    <nav className="sticky top-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-none items-center justify-between px-4 sm:px-6 lg:px-12">
        <Link className="shrink-0" to="/">
          <img
            src="/landing/zodofavicon512by512.svg"
            alt="Zodo Logo"
            className="h-[30px] w-[150px] object-contain"
          />
        </Link>

        <div className="hidden items-center gap-0.5 lg:flex">
          {navItems.map((item) => (
            <NavLinkItem key={item.label} item={item} />
          ))}
        </div>

        <div className="hidden items-center gap-3 lg:flex">
          <Button asChild size="default" variant="ghost">
            <Link to="/login">Sign in</Link>
          </Button>
          <Button asChild size="default" variant="heroOutline">
            <Link to="/book-demo">Get demo</Link>
          </Button>
        </div>

        <button
          className="p-2 text-foreground lg:hidden"
          onClick={() => setMobileOpen((current) => !current)}
          aria-label="Toggle navigation"
          aria-expanded={mobileOpen}
          aria-controls="marketing-mobile-navigation"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      <AnimatePresence>
        {mobileOpen ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            id="marketing-mobile-navigation"
            className="overflow-hidden border-t border-border bg-background lg:hidden"
          >
            <div className="space-y-1 px-4 py-4">
              {navItems.map((item) => (
                <div key={item.label}>
                  <NavLinkItem item={item} onNavigate={closeMobile} />
                </div>
              ))}
              <div className="mt-2 space-y-2 border-t border-border pt-4">
                <Button asChild className="w-full" variant="ghost">
                  <Link to="/login" onClick={closeMobile}>
                    Sign in
                  </Link>
                </Button>
                <Button asChild className="w-full" variant="heroOutline">
                  <Link to="/book-demo" onClick={closeMobile}>
                    Get demo
                  </Link>
                </Button>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </nav>
  );
}
