import {
  PromptIR,
  Constraint,
  Instruction,
  OutputContract,
  ReasoningConfig,
  TaskType,
} from "./types";
import { classifyTaskType } from "./intent-engine";

/**
 * Sections are named for the task they belong to. The headers were previously
 * identical in every prompt regardless of domain, which is the strongest visual
 * signal that a template produced the text. Role, objective, instructions and
 * examples keep their canonical names -- only the domain-flavoured sections move.
 */
function sectionLabels(taskType: TaskType): { context: string; constraints: string } {
  switch (taskType) {
    case "coding":
    case "automation":
      return { context: "TECHNICAL CONTEXT", constraints: "IMPLEMENTATION CONSTRAINTS" };
    case "writing":
    case "rewriting":
    case "marketing":
    case "creative":
      return { context: "BACKGROUND & AUDIENCE", constraints: "STYLE & CONTENT RULES" };
    case "data_analysis":
    case "analysis":
      return { context: "DATA & BACKGROUND", constraints: "ANALYSIS CONSTRAINTS" };
    default:
      return { context: "BACKGROUND CONTEXT", constraints: "CONSTRAINTS & OPERATING RULES" };
  }
}

/**
 * `createEmptyPromptIR` always sets an output contract, so "the contract
 * exists" is not a signal. A prompt gets the deliverable section only when it
 * says something beyond the default markdown format.
 */
function hasStatedOutputContract(output: OutputContract | undefined): boolean {
  if (!output) return false;
  return output.format !== "markdown" || Boolean(output.sections?.length || output.styleNotes?.length || output.schema);
}

export function createEmptyPromptIR(objective = ""): PromptIR {
  const now = Date.now();
  return {
    objective,
    context: [],
    inputs: [],
    instructions: [],
    constraints: [],
    examples: [],
    output: {
      format: "markdown",
    },
    metadata: {
      createdAt: now,
      updatedAt: now,
      version: 1,
    },
  };
}

export function renderPromptIRToString(ir: PromptIR, options: { taskType?: TaskType } = {}): string {
  const parts: string[] = [];
  const labels = sectionLabels(options.taskType ?? classifyTaskType(ir.objective));

  // Role / Persona
  if (ir.role && ir.role.trim()) {
    parts.push(`### ROLE & PERSONA\n${ir.role.trim()}`);
  }

  // Objective
  if (ir.objective && ir.objective.trim()) {
    parts.push(`### OBJECTIVE & GOAL\n${ir.objective.trim()}`);
  }

  // Audience & Tone
  if ((ir.audience && ir.audience.trim()) || (ir.tone && ir.tone.trim())) {
    const sentences = [
      ir.audience?.trim() ? `Tailor the response for ${ir.audience.trim()}.` : "",
      ir.tone?.trim() ? `Adopt a ${ir.tone.trim()} tone.` : "",
    ].filter(Boolean);
    parts.push(`### TARGET AUDIENCE & TONE\n${sentences.join(" ")}`);
  }

  // Context Blocks
  if (ir.context && ir.context.length > 0) {
    const ctxLines = ir.context
      .map((c) => c.content.trim())
      .filter(Boolean)
      .join("\n\n");
    if (ctxLines) {
      parts.push(`### ${labels.context}\n${ctxLines}`);
    }
  }

  // Input Definitions
  if (ir.inputs && ir.inputs.length > 0) {
    const inputLines = ir.inputs
      .map((inp) => `- ${inp.name}: ${inp.description || "Required input"}`)
      .join("\n");
    parts.push(`### REQUIRED INPUT VARIABLES\n${inputLines}`);
  }

  // Instructions
  if (ir.instructions && ir.instructions.length > 0) {
    const stepLines = ir.instructions
      .map((ins, i) => `${i + 1}. ${ins.text.trim()}`)
      .join("\n");
    parts.push(`### STEP-BY-STEP INSTRUCTIONS\n${stepLines}`);
  }

  // Constraints
  if (ir.constraints && ir.constraints.length > 0) {
    const wantsList = /\b(bullet|bullets|bulleted|checklist|numbered list|point-wise|list of)\b/i.test(ir.objective || "");
    const constraintLines = wantsList
      ? ir.constraints.map((c) => `- ${c.text.trim()}`).join("\n")
      : ir.constraints
          .map((c) => {
            const trimmed = c.text.trim();
            return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
          })
          .join(" ");
    parts.push(`### ${labels.constraints}\n${constraintLines}`);
  }

  // Few-Shot Examples
  if (ir.examples && ir.examples.length > 0) {
    const exLines = ir.examples
      .map(
        (ex, i) =>
          `Example ${i + 1}:\nInput:\n${ex.input}\n\nOutput:\n${ex.output}${
            ex.explanation ? `\n\nExplanation:\n${ex.explanation}` : ""
          }`
      )
      .join("\n\n");
    parts.push(`### EXAMPLES\n${exLines}`);
  }

  // Output Contract
  if (hasStatedOutputContract(ir.output)) {
    let outStr = `Format: ${ir.output.format.toUpperCase()}`;
    if (ir.output.sections && ir.output.sections.length > 0) {
      outStr += `\nRequired Sections: ${ir.output.sections.join(", ")}.`;
    }
    if (ir.output.styleNotes && ir.output.styleNotes.length > 0) {
      const notes = ir.output.styleNotes
        .map((n) => {
          const trimmed = n.trim();
          return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
        })
        .join(" ");
      outStr += `\n${notes}`;
    }
    if (ir.output.schema) {
      const schemaStr = typeof ir.output.schema === "string" ? ir.output.schema : JSON.stringify(ir.output.schema, null, 2);
      outStr += `\nJSON Schema:\n\`\`\`json\n${schemaStr}\n\`\`\``;
    }
    parts.push(`### DELIVERABLE FORMAT & OUTPUT CONTRACT\n${outStr}`);
  }

  // Reasoning Requirements
  if (ir.reasoningConfig?.mandateStepByStep || ir.reasoningConfig?.effort) {
    const effortNote = ir.reasoningConfig.effort ? ` with ${ir.reasoningConfig.effort} analytical depth` : "";
    const reasonStr = `Reason through the problem carefully before writing the final response, addressing edge cases and trade-offs${effortNote}.`;
    parts.push(`### REASONING REQUIREMENT\n${reasonStr}`);
  }

  return parts.join("\n\n");
}

import { autocorrectText } from "./autocorrect";

export function parseTextToPromptIR(rawText: string): PromptIR {
  const ir = createEmptyPromptIR(rawText);
  if (!rawText || !rawText.trim()) return ir;

  const normalized = autocorrectText(rawText).correctedText;
  const text = normalized.trim();
  ir.objective = text;

  // Extract explicit sections if markdown headers are present
  const sectionRegex = /###?\s+([^\n]+)\n([\s\S]*?)(?=(?:###?\s+|$))/gi;
  let match: RegExpExecArray | null;

  while ((match = sectionRegex.exec(text)) !== null) {
    const title = match[1].toLowerCase().trim();
    const content = match[2].trim();

    if (title.includes("role") || title.includes("persona")) {
      ir.role = content;
    } else if (title.includes("objective") || title.includes("goal")) {
      ir.objective = content;
    } else if (title.includes("instruction") || title.includes("step")) {
      ir.instructions = content
        .split(/\n+/)
        .map((line) => line.replace(/^\d+\.\s*|-\s*/, "").trim())
        .filter(Boolean)
        .map((t, idx) => ({ stepNumber: idx + 1, text: t }));
    } else if (title.includes("constraint") || title.includes("rule")) {
      ir.constraints = content
        .split(/\n+/)
        .map((line) => line.replace(/^-\s*|\[[^\]]+\]\s*/, "").trim())
        .filter(Boolean)
        .map((t) => ({ text: t, priority: "high", source: "user" }));
    } else if (title.includes("context") || title.includes("background")) {
      ir.context.push({
        content,
        type: "document",
        trustLevel: "trusted",
        relevanceScore: 0.9,
      });
    } else if (title.includes("format") || title.includes("output")) {
      ir.output.styleNotes = content.split(/\n+/).filter(Boolean);
    }
  }

  return ir;
}

/**
 * Atomic AST Modifications
 */
export function addConstraint(ir: PromptIR, constraintText: string, priority: Constraint["priority"] = "high", source: Constraint["source"] = "user"): PromptIR {
  const existing = ir.constraints.some((c) => c.text.toLowerCase() === constraintText.toLowerCase());
  if (existing) return ir;

  return {
    ...ir,
    constraints: [...ir.constraints, { text: constraintText, priority, source }],
    metadata: { ...ir.metadata, updatedAt: Date.now() },
  };
}

export function removeRedundantInstructions(ir: PromptIR): { ir: PromptIR; tokensSaved: number } {
  const uniqueInstructions: Instruction[] = [];
  const seen = new Set<string>();
  let tokensSaved = 0;

  for (const ins of ir.instructions) {
    const normalized = ins.text.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (seen.has(normalized)) {
      tokensSaved += Math.ceil(ins.text.length / 4);
    } else {
      seen.add(normalized);
      uniqueInstructions.push(ins);
    }
  }

  return {
    ir: {
      ...ir,
      instructions: uniqueInstructions,
      metadata: { ...ir.metadata, updatedAt: Date.now() },
    },
    tokensSaved,
  };
}

export function setOutputContract(ir: PromptIR, contract: Partial<OutputContract>): PromptIR {
  return {
    ...ir,
    output: {
      ...ir.output,
      ...contract,
    },
    metadata: { ...ir.metadata, updatedAt: Date.now() },
  };
}

export function updateReasoning(ir: PromptIR, reasoning: ReasoningConfig): PromptIR {
  return {
    ...ir,
    reasoningConfig: {
      ...ir.reasoningConfig,
      ...reasoning,
    },
    metadata: { ...ir.metadata, updatedAt: Date.now() },
  };
}
