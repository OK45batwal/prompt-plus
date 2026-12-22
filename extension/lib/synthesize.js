/* Shared deterministic prompt synthesizer for web, popup, and content scripts. No model runs here. */
(function (root) {
  const TECH_PATTERNS = [
    ["TypeScript", /\btypescript\b|\bts\b/i],
    ["JavaScript", /\bjavascript\b|\bjs\b/i],
    ["Python", /\bpython\b/i],
    ["SQL", /\bsql\b/i],
    ["PostgreSQL", /\bpostgres(?:ql)?\b/i],
    ["MySQL", /\bmysql\b/i],
    ["SQLite", /\bsqlite\b/i],
    ["React", /\breact\b/i],
    ["Next.js", /\bnext\.?js\b/i],
    ["Node.js", /\bnode\.?js\b/i],
    ["Prisma", /\bprisma\b/i],
    ["Tailwind CSS", /\btailwind\b/i],
    ["GraphQL", /\bgraphql\b/i],
    ["Redis", /\bredis\b/i],
    ["Docker", /\bdocker\b/i],
    ["Vitest", /\bvitest\b/i],
    ["Jest", /\bjest\b/i],
    ["Playwright", /\bplaywright\b/i],
    ["Pandas", /\bpandas\b/i],
    ["Go", /\bgolang\b|\bgo\b/],
    ["Rust", /\brust\b/i],
    ["Java", /\bjava\b/i],
    ["Swift", /\bswift\b/i],
  ];

  const SYMPTOM_PATTERNS = [
    ["HTTP 5xx error", /\b50[0-4]\b/],
    ["HTTP 4xx error", /\b40[0-9]\b|\b429\b/],
    ["TypeError / null-safety failure", /\btypeerror\b|\bundefined\b|\bnull pointer\b|\bcannot read propert/i],
    ["ReferenceError / missing symbol", /\breferenceerror\b|\bis not defined\b/i],
    ["timeout / hanging request", /\btimeout\b|\btimed out\b|\betimedout\b|\bhang(?:ing|s)?\b/i],
    ["memory leak", /\bmemory leak\b|\boom\b|\bout of memory\b/i],
    ["race condition / concurrency issue", /\brace condition\b|\bdeadlock\b|\bconcurren/i],
    ["CORS / auth failure", /\bcors\b|\bunauthorized\b|\bforbidden\b/i],
    ["hydration mismatch", /\bhydration\b/i],
    ["infinite loop / recursion", /\binfinite loop\b|\bstack overflow\b|\bmaximum call stack\b/i],
  ];

  const FORMAT_PATTERNS = [
    ["comparison table", /\btable\b|\bmatrix\b/i],
    ["checklist", /\bchecklist\b/i],
    ["pull request / diff", /\bpull request\b|\bpr\b|\bdiff\b|\bpatch\b/i],
    ["email", /\bemail\b|\bsubject line\b|\boutreach\b/i],
    ["code", /\bcode\b|\bfunction\b|\bcomponent\b|\bscript\b|\bimplementation\b/i],
    ["SQL query", /\bquery\b|\bselect\b|\bcte\b|\bmigration\b/i],
    ["JSON", /\bjson\b/i],
    ["bulleted summary", /\bbullet(?:s|ed)?\b|\btakeaways\b|\btl;?dr\b/i],
    ["step-by-step plan", /\bstep[- ]by[- ]step\b|\broadmap\b|\btimeline\b|\bmilestone/i],
    ["unit tests", /\bunit test|\btest suite|\bvitest\b|\bjest\b/i],
  ];

  const AUDIENCE_PATTERNS = [
    ["executives / leadership", /\bexecutives?\b|\bleadership\b|\bceo\b|\bcto\b|\bvp\b|\bboard\b/i],
    ["engineers / developers", /\bengineers?\b|\bdevelopers?\b|\bdevs?\b|\bengineering team\b/i],
    ["customers / users", /\bcustomers?\b|\bclients?\b|\bend[- ]users?\b|\busers?\b/i],
    ["stakeholders", /\bstakeholders?\b|\bproduct team\b|\bcross-functional\b/i],
    ["newcomers / beginners", /\bbeginners?\b|\bnon-technical\b|\bnewcomers?\b|\bonboarding\b/i],
    ["investors", /\binvestors?\b/i],
  ];

  function collectMatches(text, patterns) {
    const found = [];
    for (let i = 0; i < patterns.length; i++) {
      if (patterns[i][1].test(text)) {
        found.push(patterns[i][0]);
      }
    }
    return found;
  }

  function extractConstraints(text) {
    const clauses = text
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const constraintSignal = /\b(must|only|do not|don't|never|without|at most|under|within|avoid|exactly|preserve|no\s+\w+)\b/i;
    const matches = [];
    for (let i = 0; i < clauses.length; i++) {
      if (constraintSignal.test(clauses[i]) && clauses[i].length <= 180) {
        matches.push(clauses[i]);
      }
    }
    return matches.slice(0, 4);
  }

  function detectDomain(text, cues) {
    const lower = text.toLowerCase();

    if (
      cues.symptoms.length > 0 ||
      /\b(debug|bug|error|exception|stack trace|crash(?:ing|ed)?|failing|broken|won't work|doesn't work|not working|troubleshoot|diagnose|root cause)\b/i.test(lower)
    ) {
      return "debug";
    }
    if (
      /\b(refactor|clean up|simplify|decouple|modularize|reduce duplication|tech debt|optimize performance|rewrite cleanly)\b/i.test(lower)
    ) {
      return "refactor";
    }
    if (
      /\b(sql|postgres(?:ql)?|mysql|sqlite|select\s+.+\s+from|join|group by|cte|index|schema|migration|csv|dataframe|pandas|cohort|retention|funnel|analytics)\b/i.test(lower)
    ) {
      return "sql_data";
    }
    if (
      /\b(research|compare|comparison|evaluate|tradeoffs?|pros and cons|audit|benchmark|competitor|investigate|literature|findings|evidence)\b/i.test(lower)
    ) {
      return "research_analysis";
    }
    if (
      /\b(summarize|summary|tl;?dr|key takeaways|digest|condense|recap|meeting notes|action items)\b/i.test(lower)
    ) {
      return "summary";
    }
    if (
      /\b(email|subject line|outreach|follow[- ]?up|cold email|memo|announcement|reply|apology|cover letter|blog|article|essay|copywriting|landing page|headline|newsletter|pitch)\b/i.test(lower)
    ) {
      return "writing_email";
    }
    if (
      /\b(plan|roadmap|timeline|milestone|sprint|checklist|launch|rollout|strategy|workflow|okr)\b/i.test(lower)
    ) {
      return "planning";
    }
    if (
      cues.tech.length > 0 ||
      /\b(build|implement|code|function|class|component|hook|api|endpoint|route|script|regex|cli|unit test|test suite)\b/i.test(lower)
    ) {
      return "coding";
    }
    return "general";
  }

  function buildRoleAndGoal(domain, cues) {
    const stackNote = cues.tech.length ? " using " + cues.tech.join(", ") : "";
    const audienceNote = cues.audience.length ? " tailored for " + cues.audience.join(" and ") : "";
    const formatNote = cues.formats.length ? " delivered as " + cues.formats.join(", ") : "";

    switch (domain) {
      case "debug":
        return (
          "Act as a senior debugging engineer" +
          (cues.tech.length ? " specializing in " + cues.tech.join(", ") : "") +
          ". Isolate the root cause of the issue below" +
          (cues.symptoms.length ? " (" + cues.symptoms.join("; ") + ")" : "") +
          ", propose a minimal safe fix, and explain how to verify it."
        );
      case "refactor":
        return (
          "Act as a staff software engineer" +
          stackNote +
          ". Refactor the target code to improve clarity, modularity, and maintainability while preserving existing behavior" +
          formatNote +
          "."
        );
      case "sql_data":
        return (
          "Act as a senior analytics and database engineer" +
          stackNote +
          ". Produce an accurate, performant query or data analysis" +
          formatNote +
          audienceNote +
          "."
        );
      case "coding":
        return (
          "Act as a senior software engineer" +
          stackNote +
          ". Design and implement a clean, production-ready solution" +
          formatNote +
          " that handles real edge cases."
        );
      case "writing_email":
        return (
          "Act as a sharp communications writer. Draft the requested message" +
          audienceNote +
          formatNote +
          " so it is immediately usable without filler."
        );
      case "summary":
        return (
          "Act as a precise editor. Distill the source material into high-signal takeaways" +
          audienceNote +
          formatNote +
          " without losing critical nuance."
        );
      case "research_analysis":
        return (
          "Act as a rigorous technical and strategic analyst. Compare options, surface concrete tradeoffs, and deliver an evidence-backed assessment" +
          audienceNote +
          formatNote +
          "."
        );
      case "planning":
        return (
          "Act as a pragmatic technical lead. Turn the objective into an actionable execution plan with clear sequencing, dependencies, and risks" +
          audienceNote +
          formatNote +
          "."
        );
      default:
        return (
          "Complete the request below with clear structure, concrete reasoning, and practical detail" +
          audienceNote +
          formatNote +
          "."
        );
    }
  }

  function ensurePeriod(str) {
    const s = String(str || "").trim();
    if (!s) return "";
    return /[.!?]$/.test(s) ? s : s + ".";
  }

  function buildDomainGuidance(domain, cues) {
    switch (domain) {
      case "debug":
        return (
          "Start by stating the most likely root cause based on the symptoms and stack. " +
          "Provide the exact fix as a minimal diff or corrected code rather than vague advice, " +
          "and include a concrete verification step such as a test case, log check, or reproduction check to confirm the fix."
        );
      case "refactor":
        return (
          "Identify the structural pain points—such as coupling, duplication, or unclear boundaries—before changing any code. " +
          "Present the refactored code cleanly, call out the behavior and interface invariants preserved, " +
          "and note any follow-up cleanup or tests worth adding."
        );
      case "sql_data":
        return (
          "State any schema, join-key, or timezone and NULL assumptions upfront. " +
          "Write clean, readable SQL or analysis logic while flagging performance considerations like indexes, scans, and cardinality, " +
          "and include a quick sanity-check query or validation rule for the output."
        );
      case "coding":
        return (
          "Provide complete, idiomatic code" +
          (cues.tech.length ? " in " + cues.tech.join(", ") : "") +
          " with explicit types and error handling. Cover the boundary conditions and failure modes relevant to this task, " +
          "and keep explanations concise and tied directly to the implementation."
        );
      case "writing_email":
        return (
          "Lead with a clear subject line or opening hook that respects the reader's time. " +
          "Keep the body focused on the core message, key details, and a specific next step or call to action, " +
          "matching the register to the intended audience without corporate clichés."
        );
      case "summary":
        return (
          "Start with the headline conclusion or decision in one to two sentences, " +
          "then weave supporting points, metrics, or action items into a scannable flow. " +
          "Flag any unresolved questions or missing data rather than guessing."
        );
      case "research_analysis":
        return (
          "Define clear evaluation criteria before comparing alternatives, " +
          "weigh concrete pros, cons, and operational tradeoffs for each option, " +
          "and close with a direct recommendation tied to the stated constraints."
        );
      case "planning":
        return (
          "Break the work into ordered phases or milestones with concrete deliverables, " +
          "call out dependencies, needed skills, and top execution risks, " +
          "and define what done looks like for each phase."
        );
      default:
        return (
          "Address the core request directly using concrete reasoning and practical examples. " +
          "Respect every stated constraint and format requirement, " +
          "and surface any critical ambiguity only if it blocks a reliable answer."
        );
    }
  }

  function buildToneAndDepth(tone, level) {
    const toneMap = {
      human: "Write in a clear, natural, and conversational voice without filler.",
      code: "Technical, terse, and implementation-first: prioritize working code and concrete details.",
      copy: "Write with persuasive, punchy phrasing tailored directly to the reader.",
      exec: "Executive-ready: lead with the answer, keep takeaways crisp, and highlight decisions and risks.",
      deep: "Take a thorough, analytical approach that explains key assumptions, edge cases, and tradeoffs.",
    };
    const levelMap = {
      quick: "Keep the response tight and direct, skipping lengthy preamble.",
      deep: "Unpack important assumptions, edge cases, and tradeoffs alongside the answer.",
      expert: "Stress-test the output against edge cases, verify every constraint, and disclose any remaining risks or unknowns.",
    };
    const parts = [];
    if (tone && toneMap[tone]) parts.push(toneMap[tone]);
    if (level && levelMap[level]) parts.push(levelMap[level]);
    return parts.join(" ");
  }

  function buildFocusProse(cues) {
    const sentences = [];
    if (cues.tech.length) {
      sentences.push("Work within the " + cues.tech.join(", ") + " stack.");
    }
    if (cues.symptoms.length) {
      sentences.push("Account for the observed symptoms: " + cues.symptoms.join(", ") + ".");
    }
    if (cues.audience.length) {
      sentences.push("Tailor the explanation and framing for " + cues.audience.join(" and ") + ".");
    }
    if (cues.formats.length) {
      sentences.push("Deliver the output as a " + cues.formats.join(", ") + ".");
    }
    if (cues.constraints.length) {
      sentences.push("Explicit Constraints: " + cues.constraints.map(ensurePeriod).join(" "));
    }
    return sentences.join(" ");
  }

  function synthesizeLocalPrompt(input, options = {}) {
    const text = String(input || "").trim();
    if (!text) return "";

    const cues = {
      tech: collectMatches(text, TECH_PATTERNS),
      symptoms: collectMatches(text, SYMPTOM_PATTERNS),
      formats: collectMatches(text, FORMAT_PATTERNS),
      audience: collectMatches(text, AUDIENCE_PATTERNS),
      constraints: extractConstraints(text),
    };

    const domain = detectDomain(text, cues);
    const context = (Array.isArray(options.context) ? options.context : [])
      .map((item) => String(item || "").trim())
      .filter(Boolean);

    const paragraphs = [
      buildRoleAndGoal(domain, cues),
      "Request: " + text,
      buildFocusProse(cues),
      context.length
        ? "Incorporate these context rules throughout your response: " + context.map(ensurePeriod).join(" ")
        : "",
      buildDomainGuidance(domain, cues),
      buildToneAndDepth(options.tone, options.level),
    ];

    return paragraphs.filter(Boolean).join("\n\n");
  }

  const api = { synthesizeLocalPrompt };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PromptPlusSynthesis = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
