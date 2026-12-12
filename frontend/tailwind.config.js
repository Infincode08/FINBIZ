import forms from "@tailwindcss/forms"
import containerQueries from "@tailwindcss/container-queries"
// Theme tokens taken from the Stitch designs (the shop's design system wins where the two Stitch projects differ).
/** @type {import('tailwindcss').Config} */
export default {
  "darkMode": "class",
  "content": [
    "./index.html",
    "./src/**/*.{ts,tsx}"
  ],
  "theme": {
    "extend": {
      "colors": {
        "surface-variant": "#dae2fd",
        "surface-container-high": "#e2e7ff",
        "primary-fixed": "#e3dfff",
        "tertiary-container": "#7d4200",
        "surface-dim": "#d2d9f4",
        "on-primary-container": "#c1beff",
        "on-secondary-fixed": "#002109",
        "secondary": "#006e2d",
        "on-tertiary-fixed": "#2f1500",
        "outline": "#777586",
        "background": "#faf8ff",
        "surface": "#faf8ff",
        "tertiary-fixed-dim": "#ffb77d",
        "on-primary-fixed-variant": "#372abf",
        "inverse-primary": "#c3c0ff",
        "on-background": "#131b2e",
        "surface-container-lowest": "#ffffff",
        "inverse-surface": "#283044",
        "inverse-on-surface": "#eef0ff",
        "on-tertiary-fixed-variant": "#6e3900",
        "on-secondary-container": "#007230",
        "secondary-fixed": "#7ffc97",
        "on-primary": "#ffffff",
        "secondary-fixed-dim": "#62df7d",
        "surface-container": "#eaedff",
        "surface-container-highest": "#dae2fd",
        "error": "#ba1a1a",
        "surface-bright": "#faf8ff",
        "tertiary-fixed": "#ffdcc3",
        "on-surface": "#131b2e",
        "surface-tint": "#5148d7",
        "on-surface-variant": "#464554",
        "on-error": "#ffffff",
        "on-secondary": "#ffffff",
        "on-secondary-fixed-variant": "#005320",
        "primary-fixed-dim": "#c3c0ff",
        "on-tertiary-container": "#ffb477",
        "tertiary": "#5c2f00",
        "on-tertiary": "#ffffff",
        "primary-container": "#4338ca",
        "outline-variant": "#c7c4d7",
        "primary": "#2a14b4",
        "surface-container-low": "#f2f3ff",
        "secondary-container": "#7cf994",
        "on-primary-fixed": "#100069",
        "error-container": "#ffdad6",
        "on-error-container": "#93000a",
        "success": "#16A34A",
        "on-success": "#272727",
        "success-container": "#DCFCE7",
        "on-success-container": "#14532D",
        "warning": "#D97706",
        "on-warning": "#2A2A2A",
        "warning-container": "#FEF3C7",
        "on-warning-container": "#78350F",
        "danger": "#DC2626",
        "on-danger": "#FFFFFF",
        "danger-container": "#FEE2E2",
        "on-danger-container": "#7F1D1D",
        "light-primary": "#4338CA",
        "light-on-primary": "#FFFFFF",
        "light-primary-container": "#E0E7FF",
        "light-on-primary-container": "#1E1B4B",
        "light-secondary": "#475569",
        "light-on-secondary": "#FFFFFF",
        "light-secondary-container": "#F1F5F9",
        "light-on-secondary-container": "#1E293B",
        "light-background": "#F8FAFC",
        "light-on-background": "#0F172A",
        "light-surface": "#FFFFFF",
        "light-on-surface": "#0F172A",
        "light-surface-container-low": "#F8FAFC",
        "light-surface-container": "#F1F5F9",
        "light-surface-container-high": "#E2E8F0",
        "light-on-surface-variant": "#475569",
        "light-outline": "#94A3B8",
        "light-outline-variant": "#E2E8F0",
        "dark-primary": "#818CF8",
        "dark-on-primary": "#1E1B4B",
        "dark-primary-container": "#312E81",
        "dark-on-primary-container": "#E0E7FF",
        "dark-secondary": "#94A3B8",
        "dark-on-secondary": "#0F172A",
        "dark-secondary-container": "#1E293B",
        "dark-on-secondary-container": "#F1F5F9",
        "dark-background": "#0F172A",
        "dark-on-background": "#F8FAFC",
        "dark-surface": "#1E293B",
        "dark-on-surface": "#F8FAFC",
        "dark-surface-container-low": "#0F172A",
        "dark-surface-container": "#1E293B",
        "dark-surface-container-high": "#334155",
        "dark-on-surface-variant": "#CBD5E1",
        "dark-outline": "#64748B",
        "dark-outline-variant": "#334155"
      },
      "borderRadius": {
        "DEFAULT": "12px",
        "lg": "16px",
        "xl": "20px",
        "full": "9999px",
        "sm": "6px",
        "md": "12px"
      },
      "spacing": {
        "space-xl": "2rem",
        "gutter": "1rem",
        "margin": "1rem",
        "space-lg": "1.5rem",
        "space-xs": "0.25rem",
        "space-md": "1rem",
        "space-sm": "0.5rem",
        "gutter-xs": "4px",
        "gutter-sm": "8px",
        "gutter-md": "16px",
        "gutter-lg": "24px",
        "gutter-xl": "32px",
        "page-margin": "16px",
        "section": "24px"
      },
      "fontFamily": {
        "body-md": [
          "Inter"
        ],
        "label-md": [
          "Inter"
        ],
        "headline-lg": [
          "Inter"
        ],
        "display-lg-mobile": [
          "Inter"
        ],
        "body-sm": [
          "Inter"
        ],
        "label-sm": [
          "Inter"
        ],
        "headline-sm": [
          "Inter"
        ],
        "body-lg": [
          "Inter"
        ],
        "label-lg": [
          "Inter"
        ],
        "display-lg": [
          "Inter"
        ],
        "headline-md": [
          "Inter"
        ],
        "title-md": [
          "Inter"
        ],
        "display": [
          "\"Inter\"",
          "sans-serif"
        ],
        "headline": [
          "\"Inter\"",
          "sans-serif"
        ],
        "title": [
          "\"Inter\"",
          "sans-serif"
        ],
        "body": [
          "\"Inter\"",
          "sans-serif"
        ],
        "label": [
          "\"Inter\"",
          "sans-serif"
        ],
        "mono": [
          "\"JetBrains Mono\"",
          "monospace"
        ]
      },
      "fontSize": {
        "body-md": [
          "14px",
          {
            "lineHeight": "20px",
            "letterSpacing": "0px",
            "fontWeight": "400"
          }
        ],
        "label-md": [
          "12px",
          {
            "lineHeight": "16px",
            "letterSpacing": "0.2px",
            "fontWeight": "500"
          }
        ],
        "headline-lg": [
          "24px",
          {
            "lineHeight": "30px",
            "letterSpacing": "-0.25px",
            "fontWeight": "700"
          }
        ],
        "display-lg-mobile": [
          "28px",
          {
            "lineHeight": "34px",
            "letterSpacing": "-0.5px",
            "fontWeight": "700"
          }
        ],
        "body-sm": [
          "12px",
          {
            "lineHeight": "16px",
            "letterSpacing": "0.1px",
            "fontWeight": "400"
          }
        ],
        "label-sm": [
          "11px",
          {
            "lineHeight": "14px",
            "letterSpacing": "0.2px",
            "fontWeight": "500"
          }
        ],
        "headline-sm": [
          "18px",
          {
            "lineHeight": "24px",
            "fontWeight": "600"
          }
        ],
        "body-lg": [
          "16px",
          {
            "lineHeight": "24px",
            "fontWeight": "400"
          }
        ],
        "label-lg": [
          "14px",
          {
            "lineHeight": "20px",
            "letterSpacing": "0.1px",
            "fontWeight": "600"
          }
        ],
        "display-lg": [
          "36px",
          {
            "lineHeight": "42px",
            "letterSpacing": "-0.5px",
            "fontWeight": "700"
          }
        ],
        "headline-md": [
          "20px",
          {
            "lineHeight": "26px",
            "letterSpacing": "-0.2px",
            "fontWeight": "600"
          }
        ],
        "title-md": [
          "16px",
          {
            "lineHeight": "22px",
            "letterSpacing": "0px",
            "fontWeight": "600"
          }
        ],
        "title-lg": [
          "18px",
          {
            "lineHeight": "24px",
            "letterSpacing": "-0.1px",
            "fontWeight": "600"
          }
        ],
        "mono-sm": [
          "12px",
          {
            "lineHeight": "16px",
            "letterSpacing": "0px",
            "fontWeight": "500"
          }
        ]
      },
      "transitionDuration": {
        "state-change": "100ms",
        "surface-enter": "240ms",
        "surface-exit": "150ms"
      },
      "transitionDelay": {
        "state-change": "0ms",
        "surface-enter": "0ms",
        "surface-exit": "0ms"
      },
      "transitionTimingFunction": {
        "state-change": "ease-out",
        "surface-enter": "cubic-bezier(0.2, 0, 0, 1)",
        "surface-exit": "cubic-bezier(0.3, 0, 1, 1)"
      }
    }
  }
,
  plugins: [forms, containerQueries],
}
