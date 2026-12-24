"use client";
import Link from "next/link";

import { useState, useRef, useEffect, Suspense, type KeyboardEvent } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { accountStorageKey } from "@/lib/account-storage";
import { STORAGE_KEYS } from "@/lib/storage-keys";
import { PageHeader } from "@/components/dashboard/page-header";
import {
  Sparkles,
  Copy,
  RotateCcw,
  Check,
  Loader2,
  Zap,
  Calculator,
  Mic,
  MicOff,
  ExternalLink,
  Shield,
  Target,
  Code,
  ChevronDown,
} from "lucide-react";
import { getSavedContextBlocks, DEFAULT_CONTEXT_BLOCKS, ContextBlock } from "@/lib/context-memory";
import { estimateTokenCount, calculateCostEstimates } from "@/lib/token-calculator";
import type { EnhanceLevel } from "@/lib/llm/meta-prompt";
import { checkDeviceAvailability, enhanceWithDeviceOrFallback, preloadDeviceModel } from "@/lib/llm/device-ai";
import { useToast } from "@/components/ui/toast";
import { openAIPlatform } from "@/lib/platform-redirect";
import { MODELS, DEFAULT_MODEL_ID, getModelById, canIncurProviderCharges, providerLabel } from "@/lib/models";
import { ModelSelector } from "@/components/studio/model-selector";
import { ContextMemoryPanel } from "@/components/studio/context-memory-panel";
import { isScore } from "@/lib/score-summary";
import { OutputContractSelector, type OutputContractConfig } from "@/components/studio/output-contract-selector";
import { EnhancementFeedback } from "@/components/studio/enhancement-feedback";

const LiveEvaluation = dynamic(
  () => import("@/components/studio/live-evaluation").then((mod) => mod.LiveEvaluation),
  { ssr: false }
);
const ScoreBreakdown = dynamic(
  () => import("@/components/studio/score-breakdown").then((mod) => mod.ScoreBreakdown),
  { ssr: false }
);
const ExportCodeModal = dynamic(
  () => import("@/components/prompts/export-code-modal").then((mod) => mod.ExportCodeModal),
  { ssr: false }
);
const LoopTraceCard = dynamic(
  () => import("@/components/studio/loop-trace-card").then((mod) => mod.LoopTraceCard),
  { ssr: false }
);
const PromptDiff = dynamic(
  () => import("@/components/studio/prompt-diff").then((mod) => mod.PromptDiff),
  { ssr: false }
);
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { LoopTrace } from "@/lib/prompt-engine/loop-engine";

interface V2Intent {
  domain: string;
  taskType: string;
  goal: string;
  complexity: string;
  outputType: string;
  assumptions: string[];
  unknowns: string[];
}

interface V2Security {
  isSafe: boolean;
  riskScore: number;
  hasSecrets: boolean;
  secretsDetected: string[];
  hasPII: boolean;
  piiDetected: string[];
  isPromptInjection: boolean;
  privacyRecommendedAction: string;
}

interface V2Candidate {
  id: string;
  name: string;
  strategyName: string;
  renderedText: string;
  estimatedTokens: number;
  hybridScore: {
    totalScore: number;
    structuralScore: number;
    intentScore: number;
    constraintScore: number;
    evaluationScore: number | null;
    efficiencyScore: number;
    dimensionBreakdown: { clarity: number; specificity: number; structure: number; actionability: number | null };
  };
}

interface EnhancedResult {
  promptId?: string;
  source: string;
  engineName?: string;
  model?: string;
  saved?: boolean;
  dimensions?: { clarity: number; specificity: number; structure: number; context: number; actionability: number };
  original: { text: string; score: number | null };
  enhanced: { text: string; score: number | null };
  v2?: {
    intent: V2Intent;
    security: V2Security;
    selectedCandidate: V2Candidate;
    candidates: V2Candidate[];
    modelRouting: { recommended: string; reason: string };
    loopTrace?: LoopTrace;
  };
}

const tones = [
  "Professional",
  "Casual",
  "Friendly",
  "Formal",
  "Technical",
  "Creative",
  "Humorous",
  "Empathetic",
];
const lengths = ["Short", "Medium", "Long", "Very Long"];
const categories = [
  "Finance & Banking",
  "Blog Post",
  "Email",
  "Social Media",
  "Code",
  "Tutorial",
  "Documentation",
  "Marketing",
  "Education",
  "Other",
];

const enhanceLevels: { id: EnhanceLevel; label: string; hint: string }[] = [
  { id: "quick", label: "Quick", hint: "Concise structure & clarity" },
  { id: "deep", label: "Deep", hint: "Full role, context & steps" },
  { id: "expert", label: "Expert", hint: "Detailed constraints & examples" },
];

const resultTabs = [
  { id: "output", label: "Output" },
  { id: "changes", label: "Changes" },
] as const;

const DRAFT_KEY = STORAGE_KEYS.draft;

// Kept out of the component: React's compiler rejects impure calls (Date.now, new Date)
// in render-reachable code, and this is only used when a run finishes.
function newLocalHistoryStamp() {
  const now = new Date();
  return { id: `local_${now.getTime()}`, timestamp: now.toISOString() };
}

function PromptBuilderPage() {
  const { toast } = useToast();
  const { data: session, status: sessionStatus } = useSession();
  const accountId = session?.user?.id ?? null;
  // `undefined` while the session is still loading: reading then would hydrate the
  // unscoped (pre-account) key and assign it to whoever happens to be signed in.
  const storageKey = sessionStatus === "authenticated" ? accountStorageKey(DRAFT_KEY, accountId) : null;
  const [legacyDraftFound, setLegacyDraftFound] = useState(false);

  // Handoff links (Library, History) and the browser extension's "Web Studio" pass the
  // prompt in the query string. Before this the Studio ignored it and opened empty.
  const searchParams = useSearchParams();
  const handoffPrompt = searchParams.get("prompt");
  const handoffPromptId = searchParams.get("promptId");
  const handoffTone = searchParams.get("tone");

  const [prompt, setPrompt] = useState(handoffPrompt || "");
  const [selectedLength, setSelectedLength] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [result, setResult] = useState<EnhancedResult | null>(null);
  const [resultView, setResultView] = useState<"output" | "changes">("output");
  const [copied, setCopied] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showCostBreakdown, setShowCostBreakdown] = useState(false);
  const [enhanceLevel, setEnhanceLevel] = useState<EnhanceLevel>("deep");
  const [isListening, setIsListening] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const resultRef = useRef<HTMLElement>(null);

  // Storage-derived defaults are applied after mount so the first client render
  // matches the server; reading them here would make the two disagree.
  const [selectedModel, setSelectedModel] = useState(DEFAULT_MODEL_ID);
  const [selectedTone, setSelectedTone] = useState(
    // The extension ships its own tone vocabulary, so only exact Studio tones apply.
    handoffTone && tones.includes(handoffTone) ? handoffTone : ""
  );

  useEffect(() => {
    if (!handoffPromptId) return;
    const controller = new AbortController();
    fetch(`/api/v1/prompts/${handoffPromptId}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("not found"))))
      .then((json) => {
        const text = json?.data?.originalText;
        if (!controller.signal.aborted && typeof text === "string") setPrompt(text);
      })
      .catch(() => {
        if (!controller.signal.aborted) toast("Could not load that saved prompt.", "error");
      });
    return () => {
      controller.abort();
    };
  }, [handoffPromptId, toast]);

  // The extension hands drafts off in the URL fragment so prompt text never reaches
  // server logs or the Referer header. Consume it, then clear the fragment.
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const hashPrompt = hash.get("prompt");
    if (!hashPrompt) return;
    const hashTone = hash.get("tone");
    queueMicrotask(() => {
      setPrompt(hashPrompt);
      if (hashTone && tones.includes(hashTone)) setSelectedTone(hashTone);
    });
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }, []);

  // Context Memory Blocks State
  const [availableBlocks, setAvailableBlocks] = useState<ContextBlock[]>(DEFAULT_CONTEXT_BLOCKS);
  const [selectedBlockIds, setSelectedBlockIds] = useState<string[]>([]);
  const [outputContract, setOutputContract] = useState<OutputContractConfig>({
    taskProfile: "general",
    format: "default",
    mandateVerification: false,
    strictConstraints: false,
  });

  const toggleContextBlock = (id: string) => {
    setSelectedBlockIds((prev) =>
      prev.includes(id) ? prev.filter((bId) => bId !== id) : [...prev, id]
    );
  };

  const getContextPrefix = () => {
    const activeBlocks = availableBlocks.filter((b) => selectedBlockIds.includes(b.id));
    if (activeBlocks.length === 0) return "";
    return activeBlocks.map((b) => `[Context Memory: ${b.name}]\n${b.content}`).join("\n\n");
  };

  const getCombinedPromptWithContext = () => {
    const contextPrefix = getContextPrefix();
    if (!contextPrefix) return prompt;
    return `${contextPrefix}\n\n[User Prompt]:\n${prompt}`;
  };

  // Saved defaults and custom context blocks also come from storage, so they load
  // after mount. Declared before the draft effect so an in-progress draft still wins.
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.preferences);
        const prefs = raw ? JSON.parse(raw) : {};
        if (MODELS.some((m) => m.id === prefs.defaultModel)) setSelectedModel(prefs.defaultModel);
        if (!(handoffTone && tones.includes(handoffTone)) && prefs.defaultTone) setSelectedTone(prefs.defaultTone);
      } catch {
        // Unreadable preferences just leave the defaults in place.
      }
      setAvailableBlocks(getSavedContextBlocks(accountId));
    });
  }, [handoffTone, accountId]);

  // Restore the in-progress draft so navigating away (or a sign-in round trip) does
  // not lose what the user typed. A handoff prompt/ID always wins over the draft.
  // Deferred past hydration so the server-rendered editor is not clobbered mid-hydrate.
  useEffect(() => {
    if (handoffPrompt || handoffPromptId || !storageKey) return;
    const timer = setTimeout(() => {
      try {
        const raw = localStorage.getItem(storageKey);
        if (!raw) return;
        const draft = JSON.parse(raw);
        if (typeof draft.text === "string") setPrompt(draft.text);
        if (typeof draft.tone === "string" && tones.includes(draft.tone)) setSelectedTone(draft.tone);
        if (typeof draft.length === "string") setSelectedLength(draft.length);
        if (typeof draft.category === "string") setSelectedCategory(draft.category);
        if (draft.level === "quick" || draft.level === "deep" || draft.level === "expert") setEnhanceLevel(draft.level);
        if (typeof draft.model === "string" && MODELS.some((m) => m.id === draft.model)) setSelectedModel(draft.model);
        if (Array.isArray(draft.blockIds)) setSelectedBlockIds(draft.blockIds);
        setDraftSaved(true);
      } catch {
        // A corrupt or blocked draft must never break the editor.
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [handoffPrompt, handoffPromptId, storageKey]);

  // A draft written before accounts were scoped is nobody's yet. Offer it instead of
  // silently handing it to the account that happens to open the Studio next.
  useEffect(() => {
    if (!storageKey) return;
    const timer = setTimeout(() => {
      try {
        if (localStorage.getItem(storageKey)) return;
        if (localStorage.getItem(DRAFT_KEY)) setLegacyDraftFound(true);
      } catch {
        // Storage disabled: nothing to recover.
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [storageKey]);

  // Persist the draft, and only report "Saved" once the write actually succeeds.
  useEffect(() => {
    if (!prompt.trim() || !storageKey) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify({
            text: prompt,
            tone: selectedTone,
            length: selectedLength,
            category: selectedCategory,
            level: enhanceLevel,
            model: selectedModel,
            blockIds: selectedBlockIds,
          })
        );
        setDraftSaved(true);
      } catch {
        setDraftSaved(false);
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [prompt, selectedTone, selectedLength, selectedCategory, enhanceLevel, selectedModel, selectedBlockIds, storageKey]);

  const [savedKeys, setSavedKeys] = useState<Record<string, boolean>>({});
  const [keysLoaded, setKeysLoaded] = useState(false);

  const selectedModelData = getModelById(selectedModel);

  // Token & Cost Calculations
  const combinedText = getCombinedPromptWithContext();
  const estimatedTokens = estimateTokenCount(combinedText);
  const costEstimates = calculateCostEstimates(combinedText);

  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [errorAction, setErrorAction] = useState<{ label: string; href: string } | null>(null);
  const [paidConsent, setPaidConsent] = useState(false);
  const [runMode, setRunMode] = useState<"nano" | "cloud">("nano");
  const [nanoStatus, setNanoStatus] = useState<"available" | "unavailable" | "downloading" | "checking">("checking");
  const [deviceLoadStatus, setDeviceLoadStatus] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.allSettled([
      fetch("/api/v1/api-keys", { signal: controller.signal }).then((res) => (res.ok ? res.json() : null)),
      checkDeviceAvailability(),
    ]).then(([keysResult, nanoResult]) => {
      if (controller.signal.aborted) return;
      if (keysResult.status === "fulfilled" && Array.isArray(keysResult.value?.data)) {
        const keyMap: Record<string, boolean> = {};
        keysResult.value.data.forEach((k: { provider: string; isActive: boolean }) => {
          keyMap[k.provider] = k.isActive;
        });
        setSavedKeys(keyMap);
        const hasUnlockedKey = Object.values(keyMap).some(Boolean);
        setRunMode(hasUnlockedKey ? "cloud" : "nano");
        setSelectedModel((prev) => {
          const current = getModelById(prev);
          if (current && keyMap[current.provider] === true) return prev;
          const firstUnlocked = MODELS.find((m) => keyMap[m.provider] === true);
          return firstUnlocked ? firstUnlocked.id : prev;
        });
      }
      setKeysLoaded(true);
      if (nanoResult.status === "fulfilled") {
        setNanoStatus(nanoResult.value);
      } else {
        setNanoStatus("unavailable");
      }
    });
    return () => {
      controller.abort();
    };
  }, []);

  const handlePreloadDeviceModel = () => {
    if (runMode === "nano" && nanoStatus === "available") {
      void preloadDeviceModel().catch(() => {
        // Preload is best-effort; handleEnhance surfaces any error.
      });
    }
  };

  const handleEnhance = async () => {
    if (!prompt.trim()) return;
    setIsEnhancing(true);
    setErrorNotice(null);
    setErrorAction(null);
    setDeviceLoadStatus(null);
    setResult(null);

    const fullPrompt = getCombinedPromptWithContext();

    try {
      let finalEnhancedText: string | undefined;
      let enhanceProvider: "nano" | "webgpu" | "api" = runMode === "nano" ? "nano" : "api";
      let actualModelName = runMode === "nano" ? "on-device-ai" : selectedModelData?.rawModel || selectedModel;
      let engineName: string | undefined;
      let v2Data: EnhancedResult["v2"] | undefined;

      const selectedProviderLocked =
        keysLoaded && (!selectedModelData || savedKeys[selectedModelData.provider] !== true);

      if (runMode === "cloud" && selectedProviderLocked) {
        const lockedProvider = selectedModelData?.provider;
        setErrorNotice(
          lockedProvider
            ? `This model is locked. Add a ${providerLabel(lockedProvider)} API key in Settings to unlock it.`
            : "This model is locked. Add a provider API key in Settings to unlock it."
        );
        if (lockedProvider) {
          setErrorAction({
            label: `Add ${providerLabel(lockedProvider)} key`,
            href: `/dashboard/settings?tab=api-keys&provider=${lockedProvider}`,
          });
        }
        return;
      }

      if (runMode === "nano") {
        try {
          const deviceResult = await enhanceWithDeviceOrFallback({
            text: fullPrompt,
            category: selectedCategory,
            tone: selectedTone,
            length: selectedLength,
            level: enhanceLevel,
            onProgress: (pct, status) => {
              if (pct > 0 && pct < 100) {
                setDeviceLoadStatus(`Loading on-device model (${pct}%)...`);
              } else if (status && status !== "Ready") {
                setDeviceLoadStatus(status);
              } else {
                setDeviceLoadStatus(null);
              }
            },
          });
          if (!deviceResult.enhancedText) {
            throw new Error("On-device AI returned an empty response.");
          }
          finalEnhancedText = deviceResult.enhancedText;
          enhanceProvider = deviceResult.source;
          actualModelName = deviceResult.engineName;
          engineName = deviceResult.engineName;
        } catch (nanoErr) {
          const reason = nanoErr instanceof Error ? nanoErr.message : "On-device AI failed.";
          setErrorNotice(`${reason} Try again or switch to a Cloud model.`);
          return;
        }
      } else {
        const contractDetails = [
          outputContract.format !== "default" && `Output Format Contract: ${outputContract.format}`,
          outputContract.mandateVerification && "Requirement: Include explicit step-by-step verification checkpoints",
          outputContract.strictConstraints && "Requirement: Zero fluff, cite assumptions, enforce strict bounds",
        ].filter(Boolean).join("\n");
        const promptWithContract = contractDetails ? `${fullPrompt}\n\n[Output Contract Requirements]:\n${contractDetails}` : fullPrompt;

        const response = await fetch("/api/v2/optimize", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
          body: JSON.stringify({
            text: promptWithContract,
            taskType: outputContract.taskProfile !== "general" ? outputContract.taskProfile : undefined,
            mode: "api",
            modelId: selectedModel,
            confirmPaidUsage: paidConsent,
            tone: selectedTone,
            length: selectedLength,
            category: selectedCategory,
            level: enhanceLevel,
            targetModel: selectedModelData?.rawModel || selectedModel,
          }),
        });
        const json = await response.json();
        if (!response.ok) {
          if (json.code === "paid_consent_required") {
            setErrorAction({ label: "Allow paid runs above, then retry", href: "#paid-consent" });
          } else if (json.actionPath) {
            setErrorAction({ label: `Connect ${json.model || "a provider"} key`, href: json.actionPath });
          }
          throw new Error(json.error || "Enhancement failed. Please try again.");
        }
        if (json.data?.selectedCandidate?.renderedText) {
          enhanceProvider = "api";
          finalEnhancedText = json.data.selectedCandidate.renderedText;
          actualModelName = json.data.model || selectedModelData?.rawModel || selectedModel;
          v2Data = json.data;
        }
      }

      if (!finalEnhancedText) {
        setErrorNotice("No enhancement returned. Please try again.");
        return;
      }

      let promptId: string | undefined;
      let savedToLibrary = false;
      // Save the actual pair before requesting a server-owned assessment.
      try {
        const createRes = await fetch("/api/v1/prompts", {
          method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
          body: JSON.stringify({ originalText: fullPrompt,
            model: actualModelName,
            category: selectedCategory || null, tone: selectedTone || null, length: selectedLength || null }),
        });
        const created = await createRes.json();
        if (!createRes.ok || !created.data?.id) throw new Error("Save failed");
        const saved = await fetch(`/api/v1/prompts/${created.data.id}`, {
          method: "PATCH", headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
          body: JSON.stringify({ enhancedText: finalEnhancedText }),
        });
        if (!saved.ok) throw new Error("Save failed");
        promptId = created.data.id;
        savedToLibrary = true;
      } catch {
        setErrorNotice("Your result is ready, but could not be saved to your account. Copy it before leaving.");
      }

      let originalScore: number | null = null;
      let enhancedScore: number | null = null;
      let dimensions: EnhancedResult["dimensions"];
      if (enhanceProvider === "api" && promptId) {
        try {
          const response = await fetch("/api/v1/prompts/score", {
            method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
            body: JSON.stringify({ promptId, text: finalEnhancedText }),
          });
          const json = await response.json();
          if (response.ok && json.data?.source === "llm") {
            originalScore = isScore(json.data.originalTotal) ? json.data.originalTotal : null;
            enhancedScore = isScore(json.data.total) ? json.data.total : null;
            dimensions = json.data.dimensions;
          }
        } catch { /* Enhancement remains usable when assessment is unavailable. */ }
      }
      setResult({ promptId, source: enhanceProvider, engineName, model: actualModelName, saved: savedToLibrary, dimensions,
        original: { text: fullPrompt, score: originalScore },
        enhanced: { text: finalEnhancedText, score: enhancedScore }, v2: v2Data });
      setResultView("output");
      if (enhanceProvider === "nano" || enhanceProvider === "webgpu") {
        const displayEngine = engineName || "On-device AI";
        setAnnouncement(`Enhanced prompt ready. ${displayEngine} optimized it locally.`);
        toast(`✨ Enhanced with ${displayEngine}. Zero data left your browser.`, "success");
      } else {
        setAnnouncement("Enhanced prompt ready.");
        toast("Enhanced prompt ready.", "success");
      }
      // No account id means there is no owner for this entry; skip rather than create
      // an unscoped record the next account would inherit.
      if (accountId) {
        try {
          const historyKey = accountStorageKey(STORAGE_KEYS.history, accountId);
          const existing = JSON.parse(localStorage.getItem(historyKey) || "[]");
          const stamp = newLocalHistoryStamp();
          const entry = { id: promptId || stamp.id, originalText: fullPrompt,
            enhancedText: finalEnhancedText, model: actualModelName,
            originalScore, enhancedScore, measuredBy: enhancedScore === null ? null : "llm", timestamp: stamp.timestamp };
          localStorage.setItem(historyKey, JSON.stringify([entry, ...existing.filter((x: { originalText: string }) => x.originalText !== fullPrompt)].slice(0, 100)));
        } catch { /* Browser storage may be disabled. */ }
      }
    } catch (error) {
      console.error("Enhancement failed:", error);
      setErrorNotice(error instanceof Error ? error.message : "Enhancement failed. Please try again.");
    } finally {
      setIsEnhancing(false);
      setDeviceLoadStatus(null);
    }
  };

  const handleCopy = () => {
    if (result?.enhanced.text) {
      navigator.clipboard.writeText(result.enhanced.text);
      setCopied(true);
      toast("Copied enhanced prompt to clipboard!", "success");
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleRefine = () => {
    if (result?.enhanced?.text) {
      setPrompt(result.enhanced.text);
      toast("Loaded enhanced prompt into editor for further refinement!", "info");
    }
  };

  // A manual edit invalidates anything measured or saved against the old text.
  const handleOutputChange = (text: string) => {
    setResult((prev) =>
      prev
        ? {
            ...prev,
            saved: false,
            dimensions: undefined,
            enhanced: { text, score: null },
          }
        : null
    );
  };

  const handleRestoreOriginal = () => {
    if (!result) return;
    setPrompt(result.original.text);
    toast("Restored the original prompt into the editor.", "info");
  };

  const jumpToResult = () => {
    resultRef.current?.focus({ preventScroll: true });
    resultRef.current?.scrollIntoView({ block: "start" });
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const current = resultTabs.findIndex((tab) => tab.id === resultView);
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
        ? resultTabs.length - 1
        : event.key === "ArrowRight"
        ? (current + 1) % resultTabs.length
        : (current - 1 + resultTabs.length) % resultTabs.length;
    setResultView(resultTabs[next].id);
  };

  const handleReset = () => {
    setPrompt("");
    setResult(null);
    setSelectedTone("");
    setSelectedLength("");
    setSelectedCategory("");
    setResultView("output");
    setDraftSaved(false);
    try {
      if (storageKey) localStorage.removeItem(storageKey);
    } catch {
      // Browser storage may be disabled.
    }
  };

  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const basePromptRef = useRef<string>("");

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const handleVoiceInput = async () => {
    if (isListening) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      setIsListening(false);
      return;
    }

    const SR = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SR) {
      setErrorNotice("Voice input is not supported in this browser. Please use Chrome, Edge, or Safari.");
      toast("Voice input not supported in this browser.", "error");
      return;
    }

    // Initialize Speech Recognition with continuous interim dictation
    try {
      const rec = new SR();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";

      basePromptRef.current = prompt;

      rec.onstart = () => {
        setIsListening(true);
        setErrorNotice(null);
        toast("🎙️ Listening... Speak your prompt naturally.", "info");
      };

      rec.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      rec.onerror = (e: SpeechRecognitionErrorEvent) => {
        setIsListening(false);
        recognitionRef.current = null;
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          setErrorNotice("Microphone permission was denied. Click the lock or settings icon in your address bar to enable microphone access.");
          toast("Microphone access denied.", "error");
        } else if (e.error === "no-speech") {
          setErrorNotice("No speech detected. Please speak clearly into your microphone.");
        } else if (e.error !== "aborted") {
          setErrorNotice(`Voice input error (${e.error}). Please try again.`);
        }
      };

      rec.onresult = (e: SpeechRecognitionEvent) => {
        let finalSegment = "";
        let interimSegment = "";

        for (let i = e.resultIndex; i < e.results.length; i++) {
          const item = e.results[i];
          const transcriptText = item[0]?.transcript || "";
          if (item.isFinal) {
            finalSegment += transcriptText + " ";
          } else {
            interimSegment += transcriptText;
          }
        }

        const base = basePromptRef.current ? basePromptRef.current.trim() + " " : "";
        const combined = `${base}${finalSegment}${interimSegment}`.trimStart();
        if (combined) {
          setPrompt(combined);
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch (err: unknown) {
      setIsListening(false);
      recognitionRef.current = null;
      const msg = err instanceof Error ? err.message : "Failed to start speech recognition.";
      setErrorNotice(msg);
    }
  };

  const openInTarget = (target: "chatgpt" | "claude" | "gemini") => {
    const text = result?.enhanced.text || prompt;
    if (!text.trim()) {
      toast("No prompt to open.", "error");
      return;
    }
    openAIPlatform(target, text, (msg, type) => toast(msg, type));
  };

  const sourceLabel =
    result?.source === "api"
      ? "Cloud model enhancement"
      : result?.engineName || "On-device AI";

  return (
    <div className="space-y-6">
      <p aria-live="polite" className="sr-only">{announcement}</p>

      {/* Header */}
      <PageHeader
        title="Prompt Builder"
        description="Turn a rough request into a structured prompt you can reuse."
        actions={
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            On-device AI (any browser) · or connect a cloud key
          </span>
        }
      />

      {errorNotice && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 flex items-center justify-between gap-2">
          <span role="alert">
            ⚠️ {errorNotice}
            {errorAction && !errorAction.href.startsWith("#") && (
              <Link href={errorAction.href} className="ml-2 underline font-medium">{errorAction.label}</Link>
            )}
            {errorAction?.href.startsWith("#") && <span className="ml-2 font-medium">{errorAction.label}</span>}
          </span>
          <button onClick={() => { setErrorNotice(null); setErrorAction(null); }} className="whitespace-nowrap text-xs underline ml-2">Dismiss</button>
        </div>
      )}

      {legacyDraftFound && storageKey && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-accent/40 p-3 text-xs">
          <span>This browser has a draft saved before you signed in. Move it to your account?</span>
          <span className="flex shrink-0 gap-2">
            <button
              type="button"
              className="font-medium text-primary hover:underline"
              onClick={() => {
                try {
                  const raw = localStorage.getItem(DRAFT_KEY);
                  if (raw) localStorage.setItem(storageKey, raw);
                  localStorage.removeItem(DRAFT_KEY);
                } catch {
                  // Storage disabled: leave the old value alone.
                }
                setLegacyDraftFound(false);
                window.location.reload();
              }}
            >
              Move it here
            </button>
            <button
              type="button"
              className="text-muted-foreground hover:underline"
              onClick={() => {
                try {
                  localStorage.removeItem(DRAFT_KEY);
                } catch {
                  // Storage disabled.
                }
                setLegacyDraftFound(false);
              }}
            >
              Delete it
            </button>
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        {/* Input region */}
        <div className="space-y-6">
          {/* Editor — first thing in the workspace. */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="studio-prompt" className="text-sm font-medium">
                What do you want the AI to do?
              </label>
              <div className="flex items-center gap-3">
                {draftSaved && (
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Check className="h-3 w-3" /> Draft saved
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleVoiceInput}
                  aria-pressed={isListening}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] transition-all ${
                    isListening
                      ? "border-red-500/50 bg-red-500/10 font-semibold text-red-600 dark:text-red-400"
                      : "border-border text-muted-foreground hover:bg-accent hover:text-foreground"
                  }`}
                >
                  {isListening ? (
                    <>
                      <MicOff className="h-3 w-3" />
                      <span>Stop listening</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-3 w-3" />
                      <span>Voice input</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            <textarea
              id="studio-prompt"
              value={prompt}
              disabled={isEnhancing}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe the task, the audience, and anything the answer must include."
              className="h-44 w-full resize-none rounded-xl border border-border bg-background p-3.5 font-mono text-xs text-foreground outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/15"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex items-center gap-1 font-medium text-foreground">
                  <Zap className="h-3.5 w-3.5" /> ~{estimatedTokens} tokens
                </span>
                <span>{prompt.split(/\s+/).filter(Boolean).length} words</span>
                <span>{prompt.length} chars</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-expanded={showCostBreakdown}
                  onClick={() => setShowCostBreakdown(!showCostBreakdown)}
                  className="flex items-center gap-1 text-primary hover:underline"
                >
                  <Calculator className="h-3 w-3" /> Cost estimates
                </button>
                <button
                  type="button"
                  disabled={isEnhancing}
                  onClick={handleReset}
                  className="flex items-center gap-1 hover:text-foreground hover:underline"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              </div>
            </div>

            {showCostBreakdown && (
              <div className="space-y-1.5 border-t border-border/50 pt-2 text-[11px]">
                <p className="text-xs text-muted-foreground">
                  Verify pricing with your provider before running paid requests. Unverified prices are not quoted here.
                </p>
                <div className="grid grid-cols-2 gap-2 font-mono">
                  {costEstimates.map((c) => (
                    <div key={c.modelId} className="flex items-center justify-between rounded-lg border border-border/60 bg-accent/40 p-2">
                      <span className="mr-1 truncate font-medium">{c.modelName}</span>
                      <span className="font-semibold text-foreground">{c.formattedCost}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Structured Output Contracts & Enhancement Profiles */}
          <OutputContractSelector value={outputContract} onChange={setOutputContract} />

          {/* Selected context: removable items plus a preview of exactly what is sent. */}
          <ContextMemoryPanel
            accountId={accountId}
            availableBlocks={availableBlocks}
            selectedBlockIds={selectedBlockIds}
            onToggleBlock={toggleContextBlock}
            contextPrefix={getContextPrefix()}
            onAddBlock={(block) => {
              setAvailableBlocks((prev) => [...prev, block]);
              setSelectedBlockIds((prev) => [...prev, block.id]);
            }}
            onDeleteBlock={(id) => {
              setAvailableBlocks((prev) => prev.filter((b) => b.id !== id));
              setSelectedBlockIds((prev) => prev.filter((bId) => bId !== id));
            }}
          />

          {/* Optional controls — always below the editor, never before it. */}
          <div className="space-y-4 border-t border-border/60 pt-5">
            <p className="text-xs font-medium text-muted-foreground">Options — optional</p>

            <div role="group" aria-label="Where to run the enhancement" className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Run with</p>
              <div className="flex gap-1.5">
                {([["nano", "On-device AI"], ["cloud", "Cloud model"]] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={runMode === value}
                    onClick={() => setRunMode(value)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                      runMode === value ? "bg-foreground text-background" : "bg-background hover:bg-accent"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {runMode === "nano" ? (
                  nanoStatus === "available" ? (
                    <span>✨ Ready · Runs privately in your browser (Gemini Nano or WebGPU/WASM). First run may download a compact model.</span>
                  ) : nanoStatus === "downloading" ? (
                    <span>⏳ Downloading · On-device Gemini Nano is downloading. Switch to Cloud model to run now.</span>
                  ) : nanoStatus === "checking" ? (
                    <span>Checking on-device AI availability in this browser…</span>
                  ) : (
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span>
                        Unavailable in this browser. Use a WebAssembly-capable browser or connect a Cloud API key.
                      </span>
                      <button
                        type="button"
                        onClick={() => setRunMode("cloud")}
                        className="font-medium text-primary underline"
                      >
                        Switch to Cloud
                      </button>
                    </span>
                  )
                ) : (
                  <span>Only the selected unlocked cloud model runs. Add a provider API key in Settings to unlock models.</span>
                )}
              </div>
            </div>

            <div className={runMode === "nano" ? "opacity-60" : undefined} aria-disabled={runMode === "nano"}>
              <ModelSelector
                selectedModel={selectedModel}
                onSelectModel={(modelId) => {
                  const target = getModelById(modelId);
                  if (target && savedKeys[target.provider] === true) {
                    setSelectedModel(modelId);
                  }
                }}
                savedKeys={savedKeys}
              />
            </div>

            {canIncurProviderCharges(getModelById(selectedModel) ?? { access: "unknown" }) && (
              <label id="paid-consent" className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs">
                <input
                  type="checkbox"
                  checked={paidConsent}
                  onChange={(e) => setPaidConsent(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5"
                />
                <span>
                  This model can bill your {selectedModelData ? providerLabel(selectedModelData.provider) : "provider"} account. Tick to allow billable runs.
                  {selectedModelData?.pricing.inputPer1M != null && (
                    <span className="block text-muted-foreground">
                      ${selectedModelData.pricing.inputPer1M}/1M in · ${selectedModelData.pricing.outputPer1M}/1M out
                    </span>
                  )}
                </span>
              </label>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="studio-tone" className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Tone
                </label>
                <select
                  id="studio-tone"
                  value={selectedTone}
                  onChange={(e) => setSelectedTone(e.target.value)}
                  className="h-9 w-full rounded-xl border border-border bg-background px-2.5 text-xs font-medium outline-none focus:border-ring focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">Any</option>
                  {tones.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="studio-length" className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Length
                </label>
                <select
                  id="studio-length"
                  value={selectedLength}
                  onChange={(e) => setSelectedLength(e.target.value)}
                  className="h-9 w-full rounded-xl border border-border bg-background px-2.5 text-xs font-medium outline-none focus:border-ring focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">Any</option>
                  {lengths.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="studio-category" className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Category
                </label>
                <select
                  id="studio-category"
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="h-9 w-full rounded-xl border border-border bg-background px-2.5 text-xs font-medium outline-none focus:border-ring focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">Auto</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <div role="group" aria-label="Enhancement level" className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Enhancement level</span>
                <span className="text-[11px] text-muted-foreground">
                  {enhanceLevels.find((l) => l.id === enhanceLevel)?.hint}
                </span>
              </div>
              <div className="relative grid grid-cols-3 p-1 rounded-full border border-border bg-muted/40">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-1 left-1 rounded-full bg-primary shadow-xs"
                  style={{
                    width: `calc((100% - 0.5rem) / ${enhanceLevels.length})`,
                    transform: `translateX(${Math.max(0, enhanceLevels.findIndex((l) => l.id === enhanceLevel)) * 100}%)`,
                    transition: "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                />
                {enhanceLevels.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    aria-pressed={enhanceLevel === l.id}
                    onClick={() => setEnhanceLevel(l.id)}
                    className={`relative z-10 h-7 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      enhanceLevel === l.id
                        ? "text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            onClick={handleEnhance}
            onMouseEnter={handlePreloadDeviceModel}
            onFocus={handlePreloadDeviceModel}
            disabled={!prompt.trim() || isEnhancing}
            className={`flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-primary text-sm font-semibold text-primary-foreground shadow-sm transition-all duration-200 hover:bg-primary/90 active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              isEnhancing ? "animate-shimmer-sweep cursor-wait opacity-90" : "hover:shadow-md"
            }`}
          >
            {isEnhancing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {isEnhancing ? deviceLoadStatus || "Enhancing…" : "Enhance prompt"}
          </button>

          {result && !isEnhancing && (
            <button
              type="button"
              onClick={jumpToResult}
              className="h-10 w-full whitespace-nowrap rounded-xl border border-border text-sm font-medium hover:bg-accent lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              View result
            </button>
          )}
        </div>

        {/* Result region */}
        <section ref={resultRef} tabIndex={-1} aria-label="Result" className="space-y-4 min-w-0 outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl">
          {!result && !isEnhancing && (
            <div className="rounded-xl border border-dashed border-border p-6 text-center sm:p-8">
              <h3 className="text-sm font-medium">Your enhanced prompt will appear here</h3>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
                Use <span className="font-medium text-foreground">Output</span> for the finished prompt — editable and
                ready to copy. Use <span className="font-medium text-foreground">Changes</span> for a word-by-word
                comparison with your original. Nothing is scored until you run a check.
              </p>
            </div>
          )}

          {isEnhancing && (
            <div className="rounded-xl border border-border p-6 text-center sm:p-8">
              <Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-primary" />
              <h3 className="text-sm font-medium">{deviceLoadStatus || "Enhancing your prompt…"}</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {deviceLoadStatus
                  ? "First-time setup caches the model locally in your browser."
                  : "Preserving your intent and refining the structure"}
              </p>
            </div>
          )}

          {result && !isEnhancing && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">{sourceLabel}</p>
                <div className="flex flex-wrap items-center gap-3">
                  {result.model && <p className="text-xs text-muted-foreground">{result.model}</p>}
                  {result.saved && (
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Check className="h-3 w-3" /> Saved to your library
                    </p>
                  )}
                </div>
              </div>

              <div
                role="tablist"
                aria-label="Result view"
                onKeyDown={handleTabKeyDown}
                className="relative inline-grid grid-flow-col auto-cols-fr rounded-lg border border-border bg-muted/40 p-0.5"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0.5 left-0.5 rounded-md bg-primary shadow-2xs"
                  style={{
                    width: `calc((100% - 0.25rem) / ${resultTabs.length})`,
                    transform: `translateX(${Math.max(0, resultTabs.findIndex((t) => t.id === resultView)) * 100}%)`,
                    transition: "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                />
                {resultTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    id={`result-tab-${tab.id}`}
                    aria-selected={resultView === tab.id}
                    aria-controls={`result-panel-${tab.id}`}
                    tabIndex={resultView === tab.id ? 0 : -1}
                    onClick={() => setResultView(tab.id)}
                    className={`relative z-10 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      resultView === tab.id
                        ? "text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {resultView === "output" && (
                <div
                  role="tabpanel"
                  id="result-panel-output"
                  aria-labelledby="result-tab-output"
                  className="space-y-2 animate-smooth-in"
                >
                  <label htmlFor="studio-output" className="sr-only">Enhanced prompt</label>
                  <textarea
                    id="studio-output"
                    value={result.enhanced.text}
                    onChange={(e) => handleOutputChange(e.target.value)}
                    className="h-80 w-full resize-y rounded-xl border border-border bg-background/90 p-4 font-mono text-xs leading-relaxed text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
              )}

              {resultView === "changes" && (
                <div
                  role="tabpanel"
                  id="result-panel-changes"
                  aria-labelledby="result-tab-changes"
                  className="space-y-3 animate-smooth-in"
                >
                  <PromptDiff
                    before={result.original.text}
                    after={result.enhanced.text}
                    rationales={result.v2?.loopTrace?.improvementsApplied}
                    taskType={result.v2?.intent?.taskType}
                  />
                  <button
                    type="button"
                    onClick={handleRestoreOriginal}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium hover:bg-accent active:scale-[0.98]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Restore original into editor
                  </button>
                </div>
              )}

              {/* Primary actions, always in reach of the result. */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-all hover:bg-primary/90 active:scale-[0.98]"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied ? "Copied" : "Copy prompt"}
                </button>
                <button
                  type="button"
                  onClick={handleRefine}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium transition-all hover:bg-accent active:scale-[0.98]"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Refine
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium outline-none transition-all hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-accent active:scale-[0.98]">
                    More actions <ChevronDown className="h-3.5 w-3.5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuLabel>Open in</DropdownMenuLabel>
                    {(
                      [
                        ["chatgpt", "ChatGPT"],
                        ["claude", "Claude"],
                        ["gemini", "Gemini"],
                      ] as const
                    ).map(([target, label]) => (
                      <DropdownMenuItem key={target} onClick={() => openInTarget(target)} className="gap-2">
                        <ExternalLink className="h-3.5 w-3.5" /> {label}
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => setShowExportModal(true)} className="gap-2">
                      <Code className="h-3.5 w-3.5" /> Export as code
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              {/* Privacy-conscious micro-feedback */}
              <EnhancementFeedback
                promptId={result.promptId}
                model={result.model}
                source={result.source}
              />

              {/* Developer details stay collapsed by default. */}
              <details className="rounded-xl border border-border">
                <summary className="cursor-pointer px-4 py-3 text-sm font-medium">Developer details</summary>
                <div className="space-y-4 border-t border-border px-4 py-4">
                  {result.v2 && (
                    <div className="space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-medium text-primary">
                          <Target className="h-3.5 w-3.5" />
                          <span className="font-mono text-xs">
                            Domain: <strong className="capitalize text-foreground">{result.v2.intent.domain || "General"}</strong>
                          </span>
                          <span className="rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 font-mono text-[10px] font-medium capitalize text-primary">
                            {result.v2.intent.taskType} · {result.v2.intent.complexity}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-mono">
                          <Shield className={`h-3.5 w-3.5 ${result.v2.security.isSafe ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`} />
                          <span className={result.v2.security.isSafe ? "font-medium text-emerald-600 dark:text-emerald-400" : "font-medium text-red-600 dark:text-red-400"}>
                            {result.v2.security.isSafe ? "Security scan passed" : "Security alert"}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Only show assessments that actually ran. */}
                  {(result.v2?.selectedCandidate?.hybridScore || result.enhanced.score !== null) && (
                    <ScoreBreakdown
                      originalScore={result.original.score}
                      enhancedScore={result.enhanced.score}
                      dimensions={result.dimensions}
                      v2HybridScore={result.v2?.selectedCandidate?.hybridScore}
                    />
                  )}

                  {result.v2?.loopTrace && <LoopTraceCard loopTrace={result.v2.loopTrace} />}

                  {result.v2 && result.v2.candidates.length > 0 && (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-muted-foreground">Candidate strategy</label>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {result.v2.candidates.map((cand) => {
                          const isSelected = result.enhanced.text === cand.renderedText;
                          return (
                            <button
                              key={cand.id}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => {
                                setResult((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        promptId: undefined,
                                        saved: false,
                                        source: "engine",
                                        dimensions: undefined,
                                        original: { ...prev.original, score: null },
                                        enhanced: {
                                          text: cand.renderedText,
                                          score: null,
                                        },
                                      }
                                    : null
                                );
                              }}
                              className={`rounded-xl border p-2.5 text-left transition-all active:scale-95 ${
                                isSelected
                                  ? "border-primary bg-primary/10 font-semibold text-foreground"
                                  : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
                              }`}
                            >
                              <p className="truncate text-[11px] font-medium">{cand.name}</p>
                              <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{cand.estimatedTokens} tokens</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <LiveEvaluation
                    key={result.enhanced.text}
                    originalPrompt={result.original.text}
                    candidateText={result.enhanced.text}
                    promptId={result.promptId}
                    targetModel={selectedModelData?.rawModel || selectedModel}
                  />
                </div>
              </details>
            </>
          )}
        </section>
      </div>

      {result && (
        <ExportCodeModal
          isOpen={showExportModal}
          onClose={() => setShowExportModal(false)}
          title="Enhanced Prompt"
          promptText={result.enhanced.text}
        />
      )}
    </div>
  );
}

export default function PromptBuilderRoute() {
  return (
    <Suspense fallback={null}>
      <PromptBuilderPage />
    </Suspense>
  );
}
