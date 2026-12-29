import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: { extend: {
    colors: { bg:"var(--bg)", bg2:"var(--bg-2)", surface:"var(--surface)", surface2:"var(--surface-2)", border:"var(--border)", accent:"var(--accent)", accent2:"var(--accent-2)", text:"var(--text)", muted:"var(--muted)", warning:"var(--warning)", error:"var(--error)", success:"var(--success)" },
    fontFamily: { sans:["Inter Variable","Vazirmatn Variable","system-ui","sans-serif"], mono:["ui-monospace","SFMono-Regular","Menlo","monospace"] },
    borderRadius: { xl2:"12px" },
  }},
  plugins: [],
};
export default config;
