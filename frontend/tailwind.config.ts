import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      // Zodo logo colours are bright: text in the primary hue uses the darker
      // --primary-ink shade (blue-700 light, blue-300 dark) to keep AA contrast.
      textColor: {
        primary: {
          DEFAULT: "hsl(var(--primary-ink) / <alpha-value>)",
          foreground: "hsl(var(--primary-foreground))",
        },
      },
      fontFamily: {
        sans: ['var(--font-sans)'],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          foreground: "hsl(var(--warning-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
        chart: {
          "1": "hsl(var(--chart-1))",
          "2": "hsl(var(--chart-2))",
          "3": "hsl(var(--chart-3))",
          "4": "hsl(var(--chart-4))",
          "5": "hsl(var(--chart-5))",
        },
        "hero-bg": "hsl(var(--hero-bg))",
        "section-dark": {
          DEFAULT: "hsl(var(--section-dark))",
          foreground: "hsl(var(--section-dark-foreground))",
        },
        "badge-orange": "hsl(var(--badge-orange))",
        "badge-green": "hsl(var(--badge-green))",
        "badge-purple": "hsl(var(--badge-purple))",
        "badge-teal": "hsl(var(--badge-teal))",
        "brand-green": "hsl(var(--brand-green))",
        "brand-cyan": "hsl(var(--brand-cyan))",
        "brand-yellow": "hsl(var(--brand-yellow))",
        "brand-orange": "hsl(var(--brand-orange))",
        // Planora surfaces & status (sprint 1)
        page: "hsl(var(--page))",
        soft: { DEFAULT: "hsl(var(--soft))", 2: "hsl(var(--soft-2))" },
        line: { DEFAULT: "hsl(var(--border))", 2: "hsl(var(--line-2))" },
        ink: { DEFAULT: "hsl(var(--foreground))", 2: "hsl(var(--ink-2))" },
        faint: "hsl(var(--faint))",
        solid: "hsl(var(--solid))",
        "primary-soft": "hsl(var(--primary-soft))",
        "success-soft": "hsl(var(--success-soft))",
        "success-ink": "hsl(var(--success-ink))",
        "warning-soft": "hsl(var(--warning-soft))",
        "warning-ink": "hsl(var(--warning-ink))",
        "destructive-soft": "hsl(var(--destructive-soft))",
        "destructive-ink": "hsl(var(--destructive-ink))",
        info: { DEFAULT: "hsl(var(--info))", soft: "hsl(var(--info-soft))", ink: "hsl(var(--info-ink))" },
        pink: { DEFAULT: "hsl(var(--pink))", soft: "hsl(var(--pink-soft))" },
        teal: { DEFAULT: "hsl(var(--teal))", soft: "hsl(var(--teal-soft))" },
        // Planora raw tokens (styles/planora/tokens.css), as in the Sales CRM port.
        // Plain colours, so no /opacity modifiers.
        pl: {
          page: "var(--pl-page)",
          shell: "var(--pl-shell)",
          card: "var(--pl-card)",
          "card-2": "var(--pl-card-2)",
          soft: "var(--pl-soft)",
          "soft-2": "var(--pl-soft-2)",
          "soft-3": "var(--pl-soft-3)",
          line: "var(--pl-line)",
          "line-2": "var(--pl-line-2)",
          ink: "var(--pl-ink)",
          "ink-2": "var(--pl-ink-2)",
          muted: "var(--pl-muted)",
          faint: "var(--pl-faint)",
          solid: "var(--pl-solid)",
          "on-solid": "var(--pl-on-solid)",
          accent: "var(--pl-accent)",
          "accent-2": "var(--pl-accent-2)",
          "accent-deep": "var(--pl-accent-deep)",
          "accent-soft": "var(--pl-accent-soft)",
          "accent-line": "var(--pl-accent-line)",
          green: "var(--pl-green)",
          "green-bg": "var(--pl-green-bg)",
          red: "var(--pl-red)",
          "red-bg": "var(--pl-red-bg)",
          amber: "var(--pl-amber)",
          "amber-bg": "var(--pl-amber-bg)",
          blue: "var(--pl-blue)",
          "blue-bg": "var(--pl-blue-bg)",
          pink: "var(--pl-pink)",
          "pink-bg": "var(--pl-pink-bg)",
          teal: "var(--pl-teal)",
          "teal-bg": "var(--pl-teal-bg)",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        control: "var(--r-control)",
        "ds-xs": "var(--r-xs)",
        "ds-sm": "var(--r-sm)",
        "ds-md": "var(--r-md)",
        "ds-lg": "var(--r-lg)",
        "ds-xl": "var(--r-xl)",
      },
      boxShadow: {
        card: "var(--shadow-card)",
        lift: "var(--shadow-lift)",
        pop: "var(--shadow-pop)",
        accent: "var(--shadow-accent)",
        "pl-card": "var(--pl-shadow-card)",
        "pl-lift": "var(--pl-shadow-lift)",
        "pl-pop": "var(--pl-shadow-pop)",
      },
      transitionTimingFunction: {
        theme: "var(--ease)",
        "theme-in": "var(--ease-in)",
        spring: "var(--spring)",
        "pl-ease": "cubic-bezier(0.22, 1, 0.36, 1)",
        "pl-spring": "cubic-bezier(0.34, 1.56, 0.64, 1)",
      },
      keyframes: {
        "accordion-down": {
          from: {
            height: "0",
          },
          to: {
            height: "var(--radix-accordion-content-height)",
          },
        },
        "accordion-up": {
          from: {
            height: "var(--radix-accordion-content-height)",
          },
          to: {
            height: "0",
          },
        },
        "ds-fade-up": { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "none" } },
        "ds-pop-in": { from: { opacity: "0", transform: "scale(0.96)" }, to: { opacity: "1", transform: "none" } },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "ds-fade-up": "ds-fade-up 420ms var(--ease) both",
        "ds-pop-in": "ds-pop-in 220ms var(--ease) both",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
