const AUTHORIZING = new Set(["APPROVE", "APPROVE_WITH_NOTES", "PASS"]);
const GATE_NAMES = new Set(["aceite", "ux", "dependencias", "seguranca"]);
const EMPTY_GATES = new Set(["", "-", "nenhum", "none"]);
const LEVELS = new Map([["simples", "simples"], ["media", "media"], ["alta", "alta"], ["alto", "alta"]]);
const FINAL_REVIEW = /^final-review:\s*APPROVE\s+(\S+)\s+([0-9a-fA-F]{7,40})$/;

export function normalizeLevel(level) {
  const value = String(level ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trimStart();
  const firstTerm = value.replace(/^(?:gravidade|nivel):\s*/, "").split(/\s+/, 1)[0];
  return LEVELS.get(firstTerm.replace(/\p{P}+$/u, "")) ?? "alta";
}

function* policyLines(rawLines) {
  let fence;
  for (const rawLine of rawLines) {
    if (/^(?: {4}| {0,3}\t|\s*>)/.test(rawLine)) continue;
    const line = rawLine.trim();
    const marker = /^(?:`{3,}|~{3,})/.exec(line)?.[0];
    if (fence) {
      if (marker && marker.startsWith(fence) && marker === line) fence = undefined;
    } else if (marker) {
      fence = marker;
    } else {
      yield line;
    }
  }
}

export function maskHtmlComments(body) {
  return String(body ?? "").replace(/<!--[\s\S]*?(?:-->|$)/g, (comment) =>
    comment.split(/\r\n?|\n/).map(() => "\uFFFC").join("\n"));
}

export function parsePrFlow(body) {
  const lines = Array.from(policyLines(maskHtmlComments(body).split(/\r\n?|\n/)));
  const field = (name) => lines.find((line) => line.startsWith(name))?.slice(name.length).trim();
  const cards = (field("Cartões:") ?? "").split(",").map((card) => {
    const match = /^(\S+)\s+(codex|claude)$/.exec(card.trim());
    return match && { id: match[1], executor: match[2] };
  });
  return {
    flow: field("Fluxo:"),
    executor: field("Executor:"),
    cards: cards.every(Boolean) ? cards : [],
  };
}

export function evaluateMerge({
  level, headSha, mainSha, comments = [], labels = [], reviewDecision,
  requiredGates = [], mode = "aviso", argosAuthor, allowedAuthors,
  flow, executor, cards = [], v4Levels = [], requireV4 = false,
}) {
  const reasons = [];
  const head = headSha.toLowerCase();
  const enforcing = mode === "valer";
  const entries = comments.map((comment) => {
    const { body, author } = typeof comment === "string" ? { body: comment } : comment;
    const text = enforcing ? String(body).replace(/<!--[\s\S]*?-->/g, "") : String(body);
    const rawLines = text.split(/\r\n?|\n/);
    const firstLine = rawLines.find((line) => line.trimStart())?.trimStart() ?? "";
    return { author: author?.toLowerCase(), firstLine, lines: Array.from(policyLines(rawLines)) };
  });
  const authors = allowedAuthors === undefined ? null : new Set(Array.from(allowedAuthors, (login) => login.toLowerCase()));
  const isAllowedAuthor = (author) => !authors || authors.has(author);
  const argosLogin = argosAuthor?.toLowerCase();

  if (labels.includes("no-automerge")) {
    reasons.push("o PR tem a label no-automerge. Remova a label só depois de resolvida a pendência.");
  }
  if (enforcing && requireV4 === true && flow !== "V4") {
    reasons.push("este repositório exige a linha Fluxo: V4 no corpo do PR.");
  }

  if (!enforcing) {
    const hasCurrentFinalReview = () => entries.some(({ lines, author }) => lines.some((line) => {
      const approval = FINAL_REVIEW.exec(line);
      if (!approval) return false;
      const [, reviewer, sha] = approval;
      if (authors && reviewer === "argos" && (!argosLogin || author !== argosLogin)) return false;
      return sha.length === 40 && sha.toLowerCase() === head && isAllowedAuthor(author);
    }));
    if (!reasons.length && reviewDecision !== "APPROVED" && !hasCurrentFinalReview()) {
      reasons.push(`sem revisão final válida para o commit ${head}. Peça o parecer do revisor e registre um comentário no PR com uma linha: final-review: APPROVE <revisor> <sha> (sha = HEAD atual completo do PR, 40 hex). Push novo invalida a aprovação.`);
    }
    return { ok: reasons.length === 0, reasons };
  }

  if (reviewDecision === "CHANGES_REQUESTED") {
    reasons.push("a revisão do GitHub solicita alterações no PR.");
  }

  const abbreviatedSignals = [];
  const matchesHead = (sha, signal, authorizes) => {
    const normalizedSha = sha.toLowerCase();
    if (sha.length === 40) return normalizedSha === head;
    if (!head.startsWith(normalizedSha)) return false;
    if (!authorizes) return true;
    abbreviatedSignals.push(signal);
    return false;
  };
  const finalReviewers = new Set();
  const hasFinalReview = (lightReviewer) => finalReviewers.has("tech-lead") ||
    finalReviewers.has("argos") || finalReviewers.has(lightReviewer);
  const crossReviews = new Map();
  const gates = new Map();
  const rechecks = new Map();
  const effectiveLevel = normalizeLevel(level);
  let blocked = false;
  let integrated = false;

  for (const { firstLine, lines, author } of entries) {
    const unblocked = /^UNBLOCKED[ \t]+([0-9a-fA-F]{40})[ \t]+\S/.exec(firstLine);
    if (firstLine.startsWith("BLOCKED")) blocked = true;
    else if (authors?.has(author) && unblocked?.[1].toLowerCase() === head) blocked = false;
    const allowedAuthor = isAllowedAuthor(author);

    for (const line of lines) {
      const final = FINAL_REVIEW.exec(line);
      if (final) {
        const [, reviewer, sha] = final;
        const allowedFinalAuthor = reviewer === "argos" ? argosLogin && author === argosLogin : allowedAuthor;
        if (allowedFinalAuthor && matchesHead(sha, "final-review", true)) finalReviewers.add(reviewer);
        continue;
      }
      if (!allowedAuthor) continue;
      const cross = /^cross-review:\s+([A-Z_]+)\s+(\S+)\s+([0-9a-fA-F]{7,40})$/.exec(line);
      if (cross && matchesHead(cross[3], "cross-review", AUTHORIZING.has(cross[1]))) crossReviews.set(cross[2], cross[1]);
      const gate = /^gate:\s+(\S+)\s+([A-Z_]+)\s+([0-9a-fA-F]{7,40})$/.exec(line);
      if (gate && GATE_NAMES.has(gate[1]) && matchesHead(gate[3], "gate", AUTHORIZING.has(gate[2]))) gates.set(gate[1], gate[2]);
      const recheck = /^recheck:\s+(\S+)\s+(APPROVE|CHANGES_REQUIRED)\s+([0-9a-fA-F]{7,40})$/.exec(line);
      if (recheck && matchesHead(recheck[3], "recheck", recheck[2] === "APPROVE")) rechecks.set(recheck[1], recheck[2]);
      const integrate = /^integrate:\s+PASS\s+head=([0-9a-fA-F]{40})\s+base=([0-9a-fA-F]{40})$/.exec(line);
      if (integrate && integrate[1].toLowerCase() === head && integrate[2].toLowerCase() === mainSha?.toLowerCase()) {
        integrated = true;
      }
    }
  }

  if (blocked) reasons.push("há um BLOCKED sem UNBLOCKED posterior com o SHA completo do HEAD atual e motivo.");
  for (const [lens, verdict] of rechecks) {
    if (verdict === "CHANGES_REQUIRED") reasons.push(`recheck de ${lens} pede alterações no HEAD atual.`);
  }
  if (flow === "V4") {
    const providers = new Set(cards.map((card) => card.executor));
    if (!providers.size || [...providers].some((provider) => provider !== "claude" && provider !== "codex")) {
      reasons.push("registre Cartões com os executores codex ou claude no corpo do PR.");
    } else {
      const cardExecutor = providers.size === 2 ? "misto" : providers.values().next().value;
      if (executor !== cardExecutor) reasons.push("Executor diverge dos Cartões no corpo do PR.");

      const claudeReviewer = effectiveLevel === "alta" ? "tech-lead" : "cross-reviewer";
      for (const provider of providers) {
        const reviewer = provider === "codex" ? claudeReviewer : "codex";
        if (crossReviews.get(reviewer) !== "APPROVE") {
          reasons.push(`falta cross-review APPROVE de ${reviewer} no HEAD atual.`);
        }
      }

      const lightReviewer = effectiveLevel !== "alta" && Array.isArray(v4Levels) && v4Levels.includes(effectiveLevel)
        ? (cardExecutor === "claude" ? "codex" : claudeReviewer)
        : undefined;
      if (!hasFinalReview(lightReviewer)) {
        const reviewers = lightReviewer ? `tech-lead, Argos ou ${lightReviewer}` : "tech-lead ou Argos";
        const levelNote = effectiveLevel !== "alta" && !lightReviewer ? ` (nível ${effectiveLevel} fora de v4Levels)` : "";
        reasons.push(`falta final-review APPROVE de ${reviewers} no HEAD atual${levelNote}.`);
      }
    }
  } else {
    const crossApproved = Array.from(crossReviews.values()).includes("APPROVE");
    const correctionApproved = ["cross-reviewer", "tech-lead"].some((lens) => rechecks.get(lens) === "APPROVE");
    if (!crossApproved && !correctionApproved) reasons.push("falta cross-review APPROVE no HEAD atual.");
  }
  if (!integrated) reasons.push("falta integrate PASS para o HEAD e a main atuais.");
  if (flow !== "V4" && effectiveLevel !== "simples" && !hasFinalReview()) {
    reasons.push("falta final-review APPROVE de tech-lead ou Argos no HEAD atual.");
  }

  const triggeredGates = new Set([...requiredGates.map((name) => String(name).trim()), ...gates.keys()]);
  if (effectiveLevel === "alta") triggeredGates.add("seguranca");
  for (const name of triggeredGates) {
    if (EMPTY_GATES.has(name.toLowerCase())) continue;
    if (!GATE_NAMES.has(name)) reasons.push(`gate desconhecido: ${name}.`);
    else if (!AUTHORIZING.has(gates.get(name))) reasons.push(`gate ${name} sem resultado que autorize no HEAD atual.`);
  }
  if (!reasons.length) return { ok: true, reasons };
  for (const signal of abbreviatedSignals) {
    reasons.push(`${signal} com SHA abreviado. Registre o sinal com o SHA completo (40 hex) do HEAD atual ${head}.`);
  }
  return { ok: false, reasons };
}
