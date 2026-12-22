// src/components/ai/GlobalAiFloatingButton.tsx
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles } from "lucide-react";
import { useLocation } from "react-router-dom";
import { AiCopilotPanel } from "./AiCopilotPanel";
import { cn } from "@/lib/utils";
import { APP_SHORTCUT_EVENTS } from "@/lib/app-shortcuts";

/** Phones and portrait tablets (the dock moves to the bottom): the assistant opens from the top bar instead. */
const COMPACT_QUERY = "(max-width: 860px)";

/** Open modals, sheets, drawers and dialogs: the button hides so it never sits over them. */
const OVERLAY_SELECTOR = [
    '[aria-modal="true"]',
    '[role="dialog"][data-state="open"]',
    '[role="alertdialog"][data-state="open"]',
    ".veil:not(.out)",
    "dialog[open]",
].join(",");

/** Create / edit forms and wizards end in a Save or Next bar in the bottom-right corner. */
const FORM_ROUTE = /\/(?:add|new|create|edit)(?:\/|$)/;

function useMediaQuery(query: string) {
    const [matches, setMatches] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
    useEffect(() => {
        const media = window.matchMedia(query);
        const update = () => setMatches(media.matches);
        update();
        media.addEventListener("change", update);
        return () => media.removeEventListener("change", update);
    }, [query]);
    return matches;
}

/**
 * The Zodo AI launcher for signed-in workspace pages. `enabled` is false on
 * public, signed-out and demo pages (customer quote/proposal links, marketing
 * site, Help Center signed out). The panel itself can still be opened from the
 * top bar or the shortcut wherever the button is hidden.
 */
export function GlobalAiFloatingButton({ enabled = true }: { enabled?: boolean }) {
    const [isOpen, setIsOpen] = useState(false);
    const [isHovered, setIsHovered] = useState(false);
    const [showPulse, setShowPulse] = useState(true);
    const [hasInlineLauncher, setHasInlineLauncher] = useState(false);
    const [overlayOpen, setOverlayOpen] = useState(false);
    const location = useLocation();
    const compact = useMediaQuery(COMPACT_QUERY);
    const isFormRoute = FORM_ROUTE.test(location.pathname);

    // Stop the attention pulse after 8 seconds
    useEffect(() => {
        const timer = setTimeout(() => setShowPulse(false), 8000);
        return () => clearTimeout(timer);
    }, []);

    // Close panel on route change
    useEffect(() => {
        setIsOpen(false);
    }, [location.pathname]);

    useEffect(() => {
        if (!enabled) return undefined;
        const updatePageAction = () => {
            const inline = document.querySelector<HTMLElement>("[data-inline-ai-launcher]");
            const rect = inline?.getBoundingClientRect();
            setHasInlineLauncher(Boolean(rect && rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight));
            setOverlayOpen(Boolean(document.querySelector(OVERLAY_SELECTOR) || document.querySelector("[data-hide-ai-fab]")));
        };
        // DOM changes come in bursts (animations toggle classes); check once per frame.
        let frame = 0;
        const schedule = () => {
            if (frame) return;
            frame = window.requestAnimationFrame(() => {
                frame = 0;
                updatePageAction();
            });
        };
        updatePageAction();
        const observer = new MutationObserver(schedule);
        observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ["data-state", "aria-modal", "open", "class"],
        });
        window.addEventListener("resize", schedule);
        window.addEventListener("scroll", schedule, true);
        return () => {
            if (frame) window.cancelAnimationFrame(frame);
            observer.disconnect();
            window.removeEventListener("resize", schedule);
            window.removeEventListener("scroll", schedule, true);
        };
    }, [enabled, location.pathname]);

    useEffect(() => {
        const handleOpen = () => setIsOpen(true);
        const handleClose = () => setIsOpen(false);

        window.addEventListener(APP_SHORTCUT_EVENTS.openAi, handleOpen);
        window.addEventListener(APP_SHORTCUT_EVENTS.closeAi, handleClose);

        return () => {
            window.removeEventListener(APP_SHORTCUT_EVENTS.openAi, handleOpen);
            window.removeEventListener(APP_SHORTCUT_EVENTS.closeAi, handleClose);
        };
    }, []);

    if (!enabled) return null;

    const showButton = !isOpen && !hasInlineLauncher && !compact && !overlayOpen && !isFormRoute;

    return (
        <>
            {/* Floating Action Button */}
            <AnimatePresence>
                {showButton && (
                    <motion.div
                        initial={{ scale: 0, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0, opacity: 0 }}
                        transition={{ type: "spring", damping: 20, stiffness: 300 }}
                        // Below dialogs (z-50) and toasts, so it never covers a modal or a toast's close button.
                        className="fixed bottom-6 right-6 z-40"
                        data-testid="global-ai-fab"
                    >
                        {/* Pulse ring */}
                        {showPulse && (
                            <div className="absolute inset-0 rounded-full">
                                <div className="absolute inset-0 rounded-full bg-primary/20 animate-ping" />
                                <div className="absolute -inset-1 rounded-full bg-primary/10 animate-pulse" />
                            </div>
                        )}

                        <motion.button
                            whileHover={{ scale: 1.08 }}
                            whileTap={{ scale: 0.95 }}
                            onClick={() => setIsOpen(true)}
                            aria-label="Open Zodo AI assistant"
                            onMouseEnter={() => setIsHovered(true)}
                            onMouseLeave={() => setIsHovered(false)}
                            className={cn(
                                "relative flex items-center gap-2.5 rounded-full shadow-lg transition-all duration-300",
                                "bg-gradient-to-br from-primary to-primary",
                                "hover:shadow-xl hover:shadow-[#6c5ce7]/25",
                                "text-white",
                                isHovered ? "px-5 py-3.5" : "p-3.5"
                            )}
                            style={{
                                boxShadow: "0 8px 32px rgba(8, 145, 178, 0.3), 0 2px 8px rgba(0,0,0,0.1)",
                            }}
                        >
                            {/* Inner glow */}
                            <div className="absolute inset-0 rounded-full bg-gradient-to-t from-transparent to-white/10 pointer-events-none" />

                            <div className="relative">
                                <Sparkles
                                    size={20}
                                    className={cn(
                                        "transition-transform duration-300",
                                        isHovered && "rotate-12"
                                    )}
                                />
                            </div>

                            <AnimatePresence>
                                {isHovered && (
                                    <motion.span
                                        initial={{ width: 0, opacity: 0 }}
                                        animate={{ width: "auto", opacity: 1 }}
                                        exit={{ width: 0, opacity: 0 }}
                                        transition={{ duration: 0.2 }}
                                        className="text-sm font-semibold whitespace-nowrap overflow-hidden"
                                    >
                                        Ask Zodo AI
                                    </motion.span>
                                )}
                            </AnimatePresence>

                            {/* AI live indicator dot */}
                            <div className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 border-2 border-white">
                                <div className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-75" />
                            </div>
                        </motion.button>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Copilot Panel */}
            <AiCopilotPanel isOpen={isOpen} onClose={() => setIsOpen(false)} />
        </>
    );
}
