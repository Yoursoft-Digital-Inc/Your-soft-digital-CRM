import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight, ArrowUpCircle, Award, BarChart2, Bell, Book, BookOpen, Bot, Box, Boxes, Briefcase, Bug,
  Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, ClipboardCheck, Code, FileText, Globe,
  Heart, Home, Layers, Layout, LayoutDashboard, Lightbulb, Link as LinkIcon, Mail, MapPin,
  MessageCircle, PartyPopper, Pause, Phone, Play, Receipt, Rss, Search, Send,
  ShieldCheck, Star, Target, TrendingUp, UserCheck, UserPlus, Users, Zap,
  type LucideIcon,
} from "lucide-react";

const icons: Record<string, LucideIcon> = {
  award: Award, "bar-chart-2": BarChart2, bot: Bot, "clipboard-check": ClipboardCheck, link: LinkIcon,
  "arrow-right": ArrowRight, "arrow-up-circle": ArrowUpCircle, bell: Bell,
  book: Book, "book-open": BookOpen, box: Box, boxes: Boxes, briefcase: Briefcase,
  bug: Bug, calendar: Calendar, check: Check, "chevron-down": ChevronDown,
  "chevron-left": ChevronLeft, "chevron-right": ChevronRight, code: Code,
  "file-text": FileText, globe: Globe, heart: Heart, home: Home, layers: Layers,
  layout: Layout, "layout-dashboard": LayoutDashboard, lightbulb: Lightbulb,
  mail: Mail, "map-pin": MapPin, "message-circle": MessageCircle,
  "party-popper": PartyPopper, phone: Phone, receipt: Receipt, rss: Rss,
  search: Search, send: Send, "shield-check": ShieldCheck, star: Star,
  target: Target, "trending-up": TrendingUp, "user-check": UserCheck,
  "user-plus": UserPlus, users: Users, zap: Zap,
};

function SolutionCarousel({ track }: { track: HTMLElement }) {
  const [index, setIndex] = useState(0);
  const currentIndex = useRef(0);
  const programmaticScroll = useRef(false);
  const [paused, setPaused] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [interacting, setInteracting] = useState(false);
  const [visible, setVisible] = useState(false);
  const [compact, setCompact] = useState(() => window.matchMedia("(max-width: 1023px)").matches);
  const count = track.children.length;

  useEffect(() => {
    const query = window.matchMedia("(max-width: 1023px)");
    const update = () => setCompact(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const move = (next: number) => {
    const target = (next + count) % count;
    const card = track.children[target] as HTMLElement;
    currentIndex.current = target;
    programmaticScroll.current = true;
    setIndex(target);
    const left = card.getBoundingClientRect().left - track.getBoundingClientRect().left + track.scrollLeft - track.clientLeft;
    track.scrollTo({ left, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  };

  useEffect(() => {
    if (!compact) {
      track.removeAttribute("aria-roledescription");
      track.removeAttribute("tabindex");
      track.setAttribute("role", "group");
      track.setAttribute("aria-label", "Roofing solutions");
      Array.from(track.children).forEach(card => {
        card.removeAttribute("role");
        card.removeAttribute("aria-roledescription");
        card.removeAttribute("aria-label");
      });
      track.scrollTo({ left: 0, behavior: "instant" });
      currentIndex.current = 0;
      programmaticScroll.current = false;
      setIndex(0);
      return;
    }
    const parent = track.parentElement!;
    track.setAttribute("aria-label", "Roofing solutions");
    track.setAttribute("aria-roledescription", "carousel");
    track.setAttribute("role", "region");
    track.tabIndex = 0;
    Array.from(track.children).forEach((card, i) => {
      card.setAttribute("role", "group");
      card.setAttribute("aria-roledescription", "slide");
      card.setAttribute("aria-label", `${i + 1} of ${count}`);
    });
    let width = track.clientWidth;
    const scroll = () => {
      if (programmaticScroll.current || width !== track.clientWidth) return;
      const position = track.getBoundingClientRect().left;
      const nearest = Array.from(track.children).reduce((best, card, i, cards) =>
        Math.abs(card.getBoundingClientRect().left - position) < Math.abs(cards[best].getBoundingClientRect().left - position) ? i : best, 0);
      setIndex(nearest);
      currentIndex.current = nearest;
    };
    const enter = () => setInteracting(true);
    const leave = () => setInteracting(false);
    const focus = () => setPaused(true);
    const drag = () => { programmaticScroll.current = false; setPaused(true); };
    const scrollEnd = () => { programmaticScroll.current = false; scroll(); };
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.5 });
    observer.observe(track);
    const resize = new ResizeObserver(() => {
      if (width === track.clientWidth) return;
      width = track.clientWidth;
      const card = track.children[currentIndex.current] as HTMLElement;
      track.scrollTo({ left: card.getBoundingClientRect().left - track.getBoundingClientRect().left + track.scrollLeft - track.clientLeft, behavior: "instant" });
    });
    resize.observe(track);
    track.addEventListener("scroll", scroll, { passive: true });
    track.addEventListener("pointerdown", drag);
    track.addEventListener("scrollend", scrollEnd);
    parent.addEventListener("mouseenter", enter);
    parent.addEventListener("mouseleave", leave);
    parent.addEventListener("focusin", focus);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const motionChange = () => { if (motion.matches) setPaused(true); };
    motion.addEventListener("change", motionChange);
    return () => {
      observer.disconnect();
      resize.disconnect();
      track.removeEventListener("scroll", scroll);
      track.removeEventListener("pointerdown", drag);
      track.removeEventListener("scrollend", scrollEnd);
      parent.removeEventListener("mouseenter", enter);
      parent.removeEventListener("mouseleave", leave);
      parent.removeEventListener("focusin", focus);
      motion.removeEventListener("change", motionChange);
    };
  }, [track, count, compact]);

  useEffect(() => {
    if (!compact || paused || interacting || !visible) return;
    const timer = window.setInterval(() => { if (!document.hidden) move(index + 1); }, 3000);
    return () => window.clearInterval(timer);
  // The current card and track determine the scroll target.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, interacting, visible, index, track, compact]);

  if (!compact) return null;
  return <div className="solution-controls" role="group" aria-label="Solution carousel controls">
    <button type="button" aria-label="Previous solution" title="Previous solution" onClick={() => { setPaused(true); move(index - 1); }}><ChevronLeft size={20} /></button>
    <span className="solution-position" aria-live={paused ? "polite" : "off"}>{index + 1} / {count}</span>
    <button type="button" aria-label={paused ? "Play solution slideshow" : "Pause solution slideshow"} title={paused ? "Play slideshow" : "Pause slideshow"} onClick={() => setPaused(!paused)}>{paused ? <Play size={18} /> : <Pause size={18} />}</button>
    <button type="button" aria-label="Next solution" title="Next solution" onClick={() => { setPaused(true); move(index + 1); }}><ChevronRight size={20} /></button>
  </div>;
}

export function StaticPublicEnhancements({ root, html }: { root: RefObject<HTMLDivElement>; html: string }) {
  const [targets, setTargets] = useState<HTMLElement[]>([]);
  const [carousel, setCarousel] = useState<{ track: HTMLElement; controls: HTMLElement } | null>(null);
  useEffect(() => {
    const container = root.current;
    if (!container) return;
    setTargets(Array.from(container.querySelectorAll<HTMLElement>("[data-lucide]")));
    const track = container.querySelector<HTMLElement>(".solutions-features");
    if (!track) { setCarousel(null); return; }
    const controls = document.createElement("div");
    track.after(controls);
    setCarousel({ track, controls });
    return () => controls.remove();
  }, [root, html]);
  return <>
    {targets.map((target, index) => {
      const Icon = icons[target.dataset.lucide || ""];
      return Icon ? createPortal(<Icon aria-hidden="true" />, target, `icon-${index}`) : null;
    })}
    {carousel && createPortal(<SolutionCarousel track={carousel.track} />, carousel.controls)}
  </>;
}
