const AUTHORIZING = new Set(["APPROVE", "APPROVE_WITH_NOTES", "PASS"]);
const FINAL_REVIEW = /^\s*final-review:\s*APPROVE\s+(\S+)\s+([0-9a-fA-F]{7,40})\s*$/gm;

export function evaluateMerge({
  level = "media", headSha, mainSha, comments = [], labels = [], reviewDecision,
  requiredGates = [], mode = "aviso", argosAuthor = "argos-bot",
}) {
  const reasons = [];
  const head = headSha.toLowerCase();
  const matchesHead = (sha) => head.startsWith(sha.toLowerCase());
  const entries = comments.map((comment) => typeof comment === "string" ? { body: comment } : comment);

  if (labels.includes("no-automerge")) {
    reasons.push("o PR tem a label no-automerge. Remova a label só depois de resolvida a pendência.");
  }

  const hasFinalReview = (legacy) => entries.some(({ body, author }) =>
    Array.from(String(body).matchAll(FINAL_REVIEW)).some(([, reviewer, sha]) =>
      matchesHead(sha) && (legacy || reviewer === "tech-lead" || (reviewer === "argos" && author === argosAuthor)),
    ),
  );

  if (mode !== "valer") {
    if (!reasons.length && reviewDecision !== "APPROVED" && !hasFinalReview(true)) {
      reasons.push(`sem revisão final válida para o commit ${head.slice(0, 7)}. Peça o parecer do revisor e registre um comentário no PR com uma linha: final-review: APPROVE <revisor> <sha> (sha = início do HEAD atual do PR, 7 a 40 hex). Push novo invalida a aprovação.`);
    }
    return { ok: reasons.length === 0, reasons };
  }

  const crossReviews = new Map();
  const gates = new Map();
  const rechecks = new Map();
  const blockers = new Set();
  let integrated = false;

  for (const { body } of entries) {
    const lines = String(body).trim().split(/\r?\n/);
    const status = /^(BLOCKED|UNBLOCKED)[ \t]+([0-9a-fA-F]{7,40})(?:[ \t]+(.*))?$/.exec(lines[0].trimEnd());
    if (status) {
      const [, action, sha, reason] = status;
      if (action === "BLOCKED") blockers.add(sha.toLowerCase());
      else if (reason) blockers.delete(sha.toLowerCase());
    }

    for (const rawLine of lines) {
      const line = rawLine.trim();
      const cross = /^cross-review:\s+([A-Z_]+)\s+(\S+)\s+([0-9a-fA-F]{7,40})$/.exec(line);
      if (cross && matchesHead(cross[3])) crossReviews.set(cross[2], cross[1]);
      const gate = /^gate:\s+(aceite|ux|dependencias|seguranca)\s+([A-Z_]+)\s+([0-9a-fA-F]{7,40})$/.exec(line);
      if (gate && matchesHead(gate[3])) gates.set(gate[1], gate[2]);
      const recheck = /^recheck:\s+(\S+)\s+(APPROVE|CHANGES_REQUIRED)\s+([0-9a-fA-F]{7,40})$/.exec(line);
      if (recheck && matchesHead(recheck[3])) rechecks.set(recheck[1], recheck[2]);
      const integrate = /^integrate:\s+PASS\s+head=([0-9a-fA-F]{40})\s+base=([0-9a-fA-F]{40})$/.exec(line);
      if (integrate && integrate[1].toLowerCase() === head && integrate[2].toLowerCase() === mainSha?.toLowerCase()) {
        integrated = true;
      }
    }
  }

  if (blockers.size) reasons.push("há um BLOCKED sem UNBLOCKED posterior para o mesmo SHA.");
  for (const [lens, verdict] of rechecks) {
    if (verdict === "CHANGES_REQUIRED") reasons.push(`recheck de ${lens} pede alterações no HEAD atual.`);
  }
  const crossApproved = Array.from(crossReviews.values()).includes("APPROVE");
  const correctionApproved = ["cross-reviewer", "tech-lead"].some((lens) => rechecks.get(lens) === "APPROVE");
  if (!crossApproved && !correctionApproved) reasons.push("falta cross-review APPROVE no HEAD atual.");
  if (!integrated) reasons.push("falta integrate PASS para o HEAD e a main atuais.");
  if (level !== "simples" && !hasFinalReview(false)) reasons.push("falta final-review APPROVE de tech-lead ou Argos no HEAD atual.");

  const triggeredGates = new Set([...requiredGates, ...gates.keys()]);
  if (level === "alta") triggeredGates.add("seguranca");
  for (const name of triggeredGates) {
    if (!AUTHORIZING.has(gates.get(name))) reasons.push(`gate ${name} sem resultado que autorize no HEAD atual.`);
  }
  return { ok: reasons.length === 0, reasons };
}
