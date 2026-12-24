"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";

const PromptDemo = dynamic(
  () => import("@/components/marketing/prompt-demo").then((mod) => mod.PromptDemo),
  {
    loading: () => (
      <div
        className="min-h-[460px] rounded-2xl border border-border/60 bg-card/50 animate-pulse"
        aria-hidden="true"
      />
    ),
  }
);
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Puzzle,
  Sparkles,
  ShieldCheck,
  Cpu,
  Terminal,
  FileCode,
} from "lucide-react";
import { EXTENSION_STORE_URL } from "@/lib/version";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

// Plain-text output: compatibility list with major chat interfaces
const compatibility = [
  { name: "ChatGPT", logoSrc: "/logos/chatgpt.svg" },
  { name: "Claude", logoSrc: "/logos/claude.svg" },
  { name: "Gemini", logoSrc: "/logos/gemini.svg" },
  { name: "DeepSeek", logoSrc: "/logos/deepseek.svg" },
  { name: "Grok", logoSrc: "/logos/grok.svg" },
  { name: "Perplexity", logoSrc: "/logos/perplexity.svg" },
  { name: "Copilot", logoSrc: "/logos/copilot.svg" },
  { name: "Llama", logoSrc: "/logos/llama.svg" },
];

const pipelineStages = [
  {
    step: "01",
    name: "Pin down the goal",
    tag: "Goal",
    desc: "Pulls out what you actually want built, the stack you're using, and any implied requirements.",
    whatItDoes: "Turns a one-line wish into a concrete engineering task with your target language and runtime.",
    before: "Fix bugs in my Python web scraper and optimize connection leaks",
    after: "Inspect the provided AsyncIO + Playwright scraper, locate socket leaks, and refactor connection pooling.",
    icon: Terminal,
  },
  {
    step: "02",
    name: "Set the right expertise",
    tag: "Context",
    desc: "Frames the request with the right domain perspective so the model skips generic advice.",
    whatItDoes: "Adds a targeted role so the reply uses production patterns instead of beginner boilerplate.",
    before: "Fix bugs in my Python web scraper...",
    after: "Act as a Senior Python Systems Engineer specializing in AsyncIO and Playwright.",
    icon: Cpu,
  },
  {
    step: "03",
    name: "Add edge-case guardrails",
    tag: "Guardrails",
    desc: "Spells out error handling, security boundaries, and what the model should avoid.",
    whatItDoes: "Prevents silent failures and unsafe shortcuts by stating runtime constraints up front.",
    before: "...and optimize connection leaks",
    after: "Use Python 3.12, jittered exponential backoff, and clean context-manager teardown on SIGINT.",
    icon: ShieldCheck,
  },
  {
    step: "04",
    name: "Lock the output format",
    tag: "Format",
    desc: "Defines the exact deliverables—steps, code, or verification checks—so the reply is ready to use.",
    whatItDoes: "Requests a structured response with a runnable check so you can verify the fix immediately.",
    before: "(No output structure specified)",
    after: "1. Root cause summary (3 bullets)  2. Refactored Python script  3. Verification command",
    icon: FileCode,
  },
];

interface ComparisonExample {
  id: string;
  tabLabel: string;
  category: string;
  raw: string;
  enhanced: string;
  added: string[];
  kept: string[];
}

const comparisonExamples: ComparisonExample[] = [
  {
    id: "python",
    tabLabel: "Python AsyncIO",
    category: "Systems Engineering",
    raw: "Fix bugs in my Python web scraper and optimize connection leaks",
    enhanced: `[ROLE & PERSONA]
Act as a Senior Python Systems Engineer specializing in AsyncIO and Playwright.

[TASK & OBJECTIVE]
Inspect the provided code, identify root causes of connection timeouts and socket leaks, and refactor connection pooling.

[CONSTRAINTS & REQUIREMENTS]
- Return clean Python 3.12 code with inline explanatory comments.
- Implement exponential backoff retries with jitter and user-agent rotation.
- Guarantee proper context-manager teardown during SIGINT / cancellation.

[VERIFICATION]
Provide a test invocation snippet verifying socket closure under simulated network failure.`,
    added: [
      "Role: Senior Python AsyncIO Engineer sized specifically for network scraping.",
      "Root cause focus: Dissects connection pooling instead of superficial patching.",
      "Operational constraints: Python 3.12, jittered retries, SIGINT safety.",
      "Verification contract: Specific test script validating socket teardown.",
    ],
    kept: [
      "Subject: Your Python web scraper.",
      "Goal: Zero connection leaks and stable execution.",
      "Context: Preserves your core logic and domain constraints.",
    ],
  },
  {
    id: "typescript",
    tabLabel: "Next.js & Zod",
    category: "Full Stack",
    raw: "Create a Next.js API route that validates JSON input and handles errors",
    enhanced: `[ROLE & PERSONA]
Act as a Principal Full-Stack Engineer specializing in Next.js App Router and TypeScript.

[TASK]
Build a production-ready POST handler in \`src/app/api/v1/resource/route.ts\` enforcing strict Zod validation on incoming JSON payloads.

[SECURITY & ERROR HANDLING]
- Fail closed with 400 Bad Request on malformed schemas with detailed error maps.
- Catch unexpected runtime exceptions and return sanitized 500 responses without leaking server stack traces.
- Enforce strict typing with explicit \`NextResponse<ApiResponse>\` return signatures.

[DELIVERABLE]
Complete runnable file code followed by a verification \`curl\` test case.`,
    added: [
      "Role: Principal Full-Stack Engineer with App Router expertise.",
      "Security boundary: Fail-closed schema parsing and stack sanitization.",
      "Type safety: Explicit NextResponse generic return types.",
      "Contract: Ready-to-run file code and curl verification command.",
    ],
    kept: [
      "Requirement: Next.js API route with JSON validation and error handling.",
      "Scope: Remains focused entirely on the requested endpoint logic.",
    ],
  },
  {
    id: "sql",
    tabLabel: "PostgreSQL DBA",
    category: "Database Tuning",
    raw: "Optimize slow PostgreSQL queries on our user activity audit log table",
    enhanced: `[ROLE & PERSONA]
Act as a Staff Database Reliability Engineer specializing in PostgreSQL 16 performance tuning.

[OBJECTIVE]
Diagnose query latency across an append-heavy \`audit_logs\` table and design an indexing and vacuum strategy.

[CONSTRAINTS & STRATEGY]
- Include \`EXPLAIN (ANALYZE, BUFFERS)\` diagnostic steps.
- Recommend composite B-Tree or BRIN indexes with concurrent creation DDL (\`CREATE INDEX CONCURRENTLY\`).
- Outline autovacuum and fillfactor adjustments to prevent table bloat.

[OUTPUT SPECIFICATION]
1. Index DDL script.
2. Rewritten optimized SQL query.
3. Maintenance operational checklist.`,
    added: [
      "Role: Staff Database Reliability Engineer with PostgreSQL 16 tuning depth.",
      "Diagnostics: EXPLAIN (ANALYZE, BUFFERS) guidelines for empirical profiling.",
      "Zero-downtime DDL: CONCURRENTLY syntax to prevent production table locks.",
      "Delivery: 3-step structured migration and maintenance plan.",
    ],
    kept: [
      "Target table: User activity audit logs.",
      "Problem statement: High query latency during analytical lookups.",
    ],
  },
];


const faqs = [
  {
    q: "Is Prompt+ free to use?",
    a: "Yes. There is no paywall and no credit card required. You can enhance prompts for free using on-device AI directly in any modern browser (Chrome Gemini Nano or in-browser WebGPU/WASM in Brave, Firefox, Safari, and Edge), or connect BYOK Cloud models using your own provider API keys.",
  },
  {
    q: "Do I need to sign up to enhance prompts?",
    a: "No. You can enhance prompts instantly in the playground on this page without creating an account. Creating a free account lets you save prompts to your library, manage custom context blocks, and sync with the extension.",
  },
  {
    q: "How does On-Device AI work?",
    a: "When Chrome Built-in AI (Gemini Nano) is available, Prompt+ runs directly inside Chrome using local hardware. In any other modern browser (Brave, Firefox, Safari, Edge, or Chrome without flags), Prompt+ runs a compact open-weight model locally in your browser via WebGPU or WebAssembly (WASM). After a one-time download, your prompt never leaves your computer.",
  },
  {
    q: "Which chat platforms and models does Prompt+ support?",
    a: "Output is clean, standard plain text formatted with universal structural markers. It works seamlessly across frontier reasoning and chat models including Claude 3.7 Sonnet, GPT-4.5, o3-mini, o1, Gemini 2.5 Pro & Flash, DeepSeek R1/V3, Grok, and open weights like Llama 3.3 and Qwen 2.5 Coder.",
  },
  {
    q: "What does the Chrome Extension do?",
    a: "The Chrome Extension attaches an unobtrusive Enhance dock directly into the chat composer of supported platforms (ChatGPT, Claude, Gemini, DeepSeek). You can optimize your prompt in-place and inspect the changes before hitting enter.",
  },
  {
    q: "How are my API keys stored if I choose to connect them?",
    a: "Your API keys are encrypted at rest using AES-256-GCM encryption with dedicated server secrets. They are decrypted in-memory only during requested provider forwarding and never exposed in client bundles.",
  },
  {
    q: "Are my prompts used to train AI models?",
    a: "No. Prompt+ does not sell, log, or train models on user prompt text. In on-device mode, data never leaves your device. In server mode, prompts are processed ephemerally.",
  },
];

export default function LandingPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeComparisonTab, setActiveComparisonTab] = useState<number>(0);
  const [activePipelineStep, setActivePipelineStep] = useState<number>(0);

  useEffect(() => {
    const targets = document.querySelectorAll("[data-reveal]");
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion || !("IntersectionObserver" in window)) {
      targets.forEach((el) => el.classList.add("is-visible"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -40px 0px" }
    );
    targets.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const activeComparison = comparisonExamples[activeComparisonTab];

  return (
    <div className="relative overflow-x-hidden bg-transparent selection:bg-primary/20 selection:text-primary min-h-[100svh]">
      {/* 1. Hero Section with Live Playground */}
      <section id="playground" className="scroll-mt-24 relative hero-mesh pt-28 pb-14 sm:pb-22 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto w-full">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Hero Column */}
            <div className="lg:col-span-5 min-w-0 text-left">
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-[-0.03em] leading-[1.08] text-balance">
                Make your next prompt clearer.
              </h1>

              <p className="mt-5 text-base sm:text-lg text-muted-foreground leading-relaxed max-w-xl">
                Turn a rough request into structured, model-ready instructions with explicit roles,
                boundaries, and verifiable output contracts.
              </p>

              {/* Action Buttons */}
              <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <Link
                  href="/dashboard/new"
                  className={`group h-12 inline-flex items-center justify-between gap-3 whitespace-nowrap rounded-full bg-primary text-primary-foreground pl-5 pr-2 text-sm font-semibold hover:bg-primary/90 transition-all duration-200 shadow-sm active:scale-[0.98] ${focusRing}`}
                >
                  <span>Open Prompt Studio</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-foreground/20 transition-transform group-hover:translate-x-0.5">
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </Link>
                <Link
                  href="/extension"
                  className={`group h-12 inline-flex items-center justify-between gap-3 whitespace-nowrap rounded-full border border-border/80 bg-card/70 pl-5 pr-2 text-sm font-semibold hover:bg-accent transition-all active:scale-[0.98] shadow-2xs ${focusRing}`}
                >
                  <span>Chrome Extension</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-foreground/5 dark:bg-foreground/10 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                    <ArrowUpRight className="h-4 w-4 opacity-70" />
                  </span>
                </Link>
              </div>

              {/* Trust Indicators */}
              <div className="mt-8 pt-2 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-muted-foreground font-mono">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
                  <span>No API Key Required</span>
                </div>
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary shrink-0" />
                  <span>On-Device AI (Any Browser)</span>
                </div>
              </div>
            </div>

            {/* Right Hero Column: Interactive Playground */}
            <div className="lg:col-span-7 w-full min-w-0">
              <PromptDemo />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Model Compatibility Strip */}
      <section className="py-10 sm:py-12 bg-muted/20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <p className="text-center text-sm text-muted-foreground mb-6">
            In-chat dock for ChatGPT, Claude, Gemini &amp; DeepSeek · Plain-text copy for any model
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            {compatibility.map(({ name, logoSrc }) => (
              <div
                key={name}
                className="group flex items-center gap-2.5 px-4 py-2.5 rounded-xl border border-border/80 bg-card/70 hover:bg-card hover:border-primary/50 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 active:scale-95 cursor-default"
              >
                <div className="h-5.5 w-5.5 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-115">
                  <Image
                    src={logoSrc}
                    alt={`${name} logo`}
                    width={22}
                    height={22}
                    unoptimized
                    loading="lazy"
                    className={`h-5.5 w-5.5 object-contain ${name === "Grok" ? "dark:invert" : ""}`}
                  />
                </div>
                <span className="text-xs sm:text-sm font-semibold text-foreground/90 group-hover:text-foreground transition-colors">
                  {name}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Horizontal Architecture Pipeline */}
      <section id="pipeline" className="scroll-mt-24 py-16 sm:py-24 px-4 sm:px-6 bg-background">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl text-left" data-reveal>
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-[-0.03em] text-balance">
              From vague idea to clear instructions
            </h2>
            <p className="mt-3 text-sm sm:text-base text-muted-foreground leading-relaxed">
              Select a step to see how Prompt+ fills in what you meant to say, so you spend less time re-prompting.
            </p>
          </div>

          <div className="mt-10 space-y-6" data-reveal>
            {/* Segmented Stage Selector with GPU-composited gliding pill */}
            <div
              role="tablist"
              aria-label="Pipeline stage selector"
              className="relative grid grid-cols-4 p-1 rounded-xl bg-muted/50 border border-border/70 max-w-2xl"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-1 left-1 rounded-lg bg-card border border-border/60 shadow-2xs tap-pill-glide"
                style={{
                  width: `calc((100% - 0.5rem) / ${pipelineStages.length})`,
                  transform: `translateX(${activePipelineStep * 100}%)`,
                }}
              />
              {pipelineStages.map((stage, idx) => {
                const isActive = activePipelineStep === idx;
                return (
                  <button
                    key={stage.step}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActivePipelineStep(idx)}
                    className={`relative z-10 flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 sm:px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${focusRing} ${
                      isActive
                        ? "text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <span className="hidden sm:inline font-mono-zero text-primary">{stage.step}</span>
                    <span>{stage.tag}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {pipelineStages.map((stage, idx) => {
                const Icon = stage.icon;
                const isActive = activePipelineStep === idx;
                return (
                  <button
                    key={stage.step}
                    type="button"
                    onClick={() => setActivePipelineStep(idx)}
                    aria-pressed={isActive}
                    className={`text-left rounded-2xl border p-5 flex flex-col justify-between transition-all cursor-pointer ${focusRing} ${
                      isActive
                        ? "border-primary bg-card shadow-md ring-1 ring-primary/20"
                        : "border-border/80 bg-card/70 hover:bg-card"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <span className="font-mono tabular-nums text-xs font-bold text-primary">{stage.step}</span>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-accent text-muted-foreground border border-border/60">
                          {stage.tag}
                        </span>
                      </div>
                      <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-3">
                        <Icon className="h-4.5 w-4.5" />
                      </div>
                      <h3 className="text-base font-bold text-foreground">{stage.name}</h3>
                      <p className="mt-2 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                        {stage.desc}
                      </p>
                    </div>

                    <div className="mt-4 text-[11px] font-mono tabular-nums text-muted-foreground">
                      Step {idx + 1} of 4
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Stage Detail & Real Before/After Fragment */}
            {(() => {
              const selected = pipelineStages[activePipelineStep];
              return (
                <div className="mt-6 rounded-2xl border border-border/80 bg-card p-5 sm:p-6 shadow-xs">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pb-4">
                    <div>
                      <p className="text-xs font-mono tabular-nums text-primary font-semibold">
                        Step {selected.step} · {selected.name}
                      </p>
                      <p className="mt-1 text-sm text-foreground/90 leading-relaxed">
                        <span className="font-semibold text-foreground">What changes: </span>
                        {selected.whatItDoes}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5">
                      <p className="text-xs font-semibold text-muted-foreground mb-1.5">Before</p>
                      <p className="font-mono text-xs text-foreground/85 leading-relaxed">
                        &quot;{selected.before}&quot;
                      </p>
                    </div>
                    <div className="rounded-xl border border-primary/30 bg-primary/5 p-3.5">
                      <p className="text-xs font-semibold text-primary mb-1.5">After</p>
                      <p className="font-mono text-xs text-foreground leading-relaxed">
                        &quot;{selected.after}&quot;
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </section>

      {/* 4. Side-by-Side Prompt Transformation */}
      <section
        id="compare"
        className="scroll-mt-24 py-16 sm:py-24 px-4 sm:px-6 bg-muted/15"
        style={{ contentVisibility: "auto", containIntrinsicSize: "auto 600px" }}
      >
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6" data-reveal>
            <div className="max-w-2xl text-left">
              <h2 className="text-2xl sm:text-4xl font-extrabold tracking-[-0.03em] text-balance">
                See what changes before you send
              </h2>
              <p className="mt-3 text-sm sm:text-base text-muted-foreground leading-relaxed">
                Your original goal stays intact while missing context, edge-case rules, and output format are filled in.
              </p>
            </div>

            {/* Example Category Tabs */}
            <div
              className="relative inline-grid grid-flow-col auto-cols-fr p-1 rounded-xl bg-card border border-border/80 shadow-2xs shrink-0 max-w-full overflow-x-auto"
              role="tablist"
              aria-label="Example Categories"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-1 left-1 rounded-lg bg-primary shadow-xs"
                style={{
                  width: `calc((100% - 0.5rem) / ${comparisonExamples.length})`,
                  transform: `translateX(${activeComparisonTab * 100}%)`,
                  transition: "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              />
              {comparisonExamples.map((ex, idx) => (
                <button
                  key={ex.id}
                  type="button"
                  role="tab"
                  aria-selected={activeComparisonTab === idx}
                  onClick={() => setActiveComparisonTab(idx)}
                  className={`relative z-10 whitespace-nowrap px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer ${focusRing} ${
                    activeComparisonTab === idx
                      ? "text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {ex.tabLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Balanced Two-Column Comparison */}
          <div className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Left Card: Original Request + Preserved Intent + Compact What Changed */}
            <div
              key={`${activeComparison.id}-raw`}
              className="min-w-0 rounded-2xl border border-border/80 bg-card p-5 sm:p-6 flex flex-col gap-5 animate-smooth-in"
              data-reveal
            >
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-amber-500 inline-block" />
                  Original Request
                </h3>
                <span className="text-xs font-mono text-muted-foreground">{activeComparison.category}</span>
              </div>

              <p className="rounded-xl border border-border/70 bg-muted/30 p-4 font-mono text-xs text-foreground/90 leading-relaxed">
                &quot;{activeComparison.raw}&quot;
              </p>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-foreground">
                  Core intent preserved
                </h4>
                <ul className="space-y-2">
                  {activeComparison.kept.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-xs text-muted-foreground">
                      <Check className="h-3.5 w-3.5 text-primary mt-0.5 shrink-0" strokeWidth={2.5} />
                      <span className="leading-relaxed">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2 pt-1">
                <h4 className="text-xs font-semibold text-foreground">
                  What changed
                </h4>
                <ul className="space-y-2">
                  {activeComparison.added.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-xs text-foreground/85">
                      <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" strokeWidth={2.5} />
                      <span className="leading-relaxed">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-1 text-[11px] font-mono text-muted-foreground">
                Raw input · Unstructured
              </div>
            </div>

            {/* Right Card: Enhanced Structured Prompt */}
            <div
              key={`${activeComparison.id}-enhanced`}
              className="min-w-0 rounded-2xl border border-primary/30 bg-card p-5 sm:p-6 flex flex-col gap-5 animate-smooth-in"
              data-reveal
              style={{ transitionDelay: "70ms" }}
            >
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-bold flex items-center gap-1.5 text-primary">
                  <Sparkles className="h-4 w-4 text-primary" />
                  Structured Prompt
                </h3>
                <span className="text-xs font-mono text-primary font-medium">Ready to send</span>
              </div>

              <pre className="rounded-xl border border-primary/20 bg-muted/20 p-4 font-mono text-xs text-foreground/90 leading-relaxed whitespace-pre-wrap max-h-96 overflow-y-auto shadow-2xs">
                {activeComparison.enhanced}
              </pre>

              <div className="pt-1 flex items-center justify-between text-[11px] font-mono text-primary">
                <span>Editable plain text</span>
                <Link
                  href={`/dashboard/new?prompt=${encodeURIComponent(activeComparison.enhanced)}`}
                  className={`whitespace-nowrap font-semibold underline hover:opacity-80 rounded ${focusRing}`}
                >
                  Test in Studio →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. In-Chat Extension Experience */}
      <section
        id="extension"
        className="scroll-mt-24 py-16 sm:py-24 px-4 sm:px-6 bg-background"
        style={{ contentVisibility: "auto", containIntrinsicSize: "auto 700px" }}
      >
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl text-left" data-reveal>
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-[-0.03em] text-balance">
              Improve prompts without leaving your chat
            </h2>
            <p className="mt-3 text-sm sm:text-base text-muted-foreground leading-relaxed">
              The free Chrome extension adds an Enhance dock right inside ChatGPT, Claude, Gemini, and DeepSeek. Review every change before you hit send.
            </p>
          </div>

          <figure className="mt-10" data-reveal>
            <div className="rounded-2xl border border-border/80 bg-card overflow-hidden shadow-sm">
              <Image
                src="/screenshots/01-one-click-optimizer.png"
                alt="Prompt+ in-chat dock showing a rough prompt rewritten into structured instructions inside the chat composer"
                width={1280}
                height={800}
                loading="lazy"
                sizes="(min-width: 1024px) 1152px, 100vw"
                className="w-full h-auto"
              />
            </div>
            <figcaption className="mt-3 text-sm text-foreground/85 leading-relaxed">
              In-place Enhance dock: inspect the structured rewrite directly under your chat input before sending.
            </figcaption>
          </figure>

          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4" data-reveal>
            <div className="rounded-xl border border-border/80 bg-card p-4">
              <h3 className="text-sm font-bold text-foreground">1. One-click dock</h3>
              <p className="mt-1 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                Sits below your prompt box in ChatGPT, Claude, Gemini, and DeepSeek—no tab switching.
              </p>
            </div>
            <div className="rounded-xl border border-border/80 bg-card p-4">
              <h3 className="text-sm font-bold text-foreground">2. Review before sending</h3>
              <p className="mt-1 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                Compare the rewrite in-place and edit or apply it only when it matches what you want.
              </p>
            </div>
            <div className="rounded-xl border border-border/80 bg-card p-4">
              <h3 className="text-sm font-bold text-foreground">3. Local or custom key</h3>
              <p className="mt-1 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                Run privately on-device with Chrome Gemini Nano or in-browser WebGPU/WASM, or connect your own BYOK Cloud model key.
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <a
              href={EXTENSION_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={`group h-11 inline-flex items-center justify-between gap-3 whitespace-nowrap rounded-full bg-primary text-primary-foreground pl-5 pr-2 text-sm font-semibold hover:bg-primary/90 transition-all active:scale-[0.98] shadow-xs ${focusRing}`}
            >
              <span className="flex items-center gap-2">
                <Puzzle className="h-4 w-4" />
                Add to Chrome Free
              </span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-foreground/20 transition-transform group-hover:translate-x-0.5">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </a>
            <Link
              href="/extension"
              className={`h-11 inline-flex items-center justify-center whitespace-nowrap rounded-full border border-border/80 bg-background px-5 text-sm font-semibold hover:bg-accent transition-colors active:scale-[0.98] ${focusRing}`}
            >
              Extension Setup Guide
            </Link>
          </div>
        </div>
      </section>

      {/* 6. Frequently Asked Questions */}
      <section
        id="faq"
        className="scroll-mt-24 py-16 sm:py-24 px-4 sm:px-6 bg-muted/15"
        style={{ contentVisibility: "auto", containIntrinsicSize: "auto 600px" }}
      >
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-10" data-reveal>
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-[-0.03em]">
              Questions &amp; Answers
            </h2>
          </div>

          <div className="faq-surface rounded-2xl px-6 sm:px-8 py-2 divide-y divide-border/70 shadow-xs" data-reveal>
            {faqs.map((f, idx) => {
              const panelId = `faq-panel-${idx}`;
              const buttonId = `faq-button-${idx}`;
              const isOpen = openFaq === idx;
              return (
                <div key={f.q} className="py-4.5 transition-colors">
                  <h3>
                    <button
                      type="button"
                      id={buttonId}
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className={`w-full flex items-center justify-between gap-4 text-left py-1 rounded-lg group transition-colors ${focusRing}`}
                    >
                      <span className="text-sm sm:text-base font-semibold text-foreground group-hover:text-primary transition-colors">
                        {f.q}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`flex h-6 w-6 items-center justify-center rounded-full border text-xs font-mono transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] shrink-0 ${
                          isOpen
                            ? "border-primary/40 bg-primary/10 text-primary rotate-45 scale-105"
                            : "border-border/80 text-muted-foreground group-hover:border-border rotate-0"
                        }`}
                      >
                        +
                      </span>
                    </button>
                  </h3>
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    className={`grid transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                      isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0 pointer-events-none"
                    }`}
                  >
                    <div className="overflow-hidden">
                      <p className="pr-10 pt-2 pb-1 text-sm text-foreground/85 leading-relaxed text-pretty">
                        {f.a}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. Bottom Call to Action */}
      <section className="py-16 sm:py-24 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto text-center" data-reveal>
          <div className="terminal-window p-8 sm:p-14 relative overflow-hidden">
            <div className="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-primary/10 blur-3xl pointer-events-none" />
            <div className="relative z-10">
              <h2 className="text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] text-balance">
                Ready to make your prompts model-ready?
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground mt-3 max-w-lg mx-auto text-pretty">
                Start with our web-based Prompt Studio, or install the Chrome extension and optimize
                instructions in real time.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
                <Link
                  href="/dashboard/new"
                  className={`group h-12 inline-flex items-center justify-between gap-3 whitespace-nowrap rounded-full bg-primary text-primary-foreground pl-5 pr-2 text-sm font-semibold hover:bg-primary/90 transition-all duration-200 active:scale-[0.98] shadow-sm ${focusRing}`}
                >
                  <span>Open Prompt Studio</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-foreground/20 transition-transform group-hover:translate-x-0.5">
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </Link>
                <Link
                  href="/extension"
                  className={`group h-12 inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full border border-border/80 bg-card/70 px-5 text-sm font-semibold hover:bg-accent transition-all active:scale-[0.98] shadow-2xs ${focusRing}`}
                >
                  <span>Chrome Extension</span>
                  <ArrowUpRight className="h-4 w-4 opacity-70" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
