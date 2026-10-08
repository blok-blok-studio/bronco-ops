// Contract and quote body text, written by the crew, never generated.
//
// Colton pastes the output of his own ChatGPT prompt: a title per item and a
// description under it, usually as "* bullet" lines. These helpers keep that
// shape intact between the editor and the customer-facing pages. Pure
// functions, no React, so they are unit-tested directly.

const isBlank = (s) => typeof s !== "string" || !s.trim();

// A contract body is a list of { title, body } sections. Contracts saved
// before 2026-10 carry the old scope / exclusions / notes strings instead, and
// signed ones are locked, so those are read as three sections rather than
// migrated.
export function contractSections(contract) {
  if (!contract) return [];
  const sections = (Array.isArray(contract.sections) ? contract.sections : [])
    .filter((s) => s && (!isBlank(s.title) || !isBlank(s.body)))
    .map((s) => ({ title: (s.title || "").trim(), body: s.body || "" }));
  // An empty array is what contractDefaults() spreads under an old contract,
  // so it must not hide the legacy text; only written sections replace it.
  if (sections.length) return sections;
  const legacy = [
    ["Scope of work", contract.scope],
    ["Exclusions", contract.exclusions],
    ["Job notes", contract.notes],
  ];
  return legacy.filter(([, body]) => !isBlank(body)).map(([title, body]) => ({ title, body }));
}

// Splits a pasted body into lines the page can render: a line starting with
// "*", "-" or "•" becomes a bullet, anything else is text, blank lines are
// kept so paragraphs stay apart.
export function bodyLines(body) {
  if (isBlank(body)) return [];
  return body
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((raw) => {
      const line = raw.trim();
      const m = line.match(/^[*\-•]\s*(.*)$/);
      if (m) return { type: "bullet", text: m[1].trim() };
      return { type: "text", text: line };
    });
}

// Groups bodyLines() output into render blocks: consecutive bullets become one
// list, each text line is its own paragraph, blank lines close the current
// list and otherwise render as a spacer.
export function bodyBlocks(body) {
  const blocks = [];
  for (const line of bodyLines(body)) {
    if (line.type === "bullet") {
      const last = blocks[blocks.length - 1];
      if (last && last.type === "list") last.items.push(line.text);
      else blocks.push({ type: "list", items: [line.text] });
    } else if (line.text) {
      blocks.push({ type: "text", text: line.text });
    } else {
      blocks.push({ type: "gap" });
    }
  }
  // Leading and trailing gaps only add empty space on the page.
  while (blocks.length && blocks[0].type === "gap") blocks.shift();
  while (blocks.length && blocks[blocks.length - 1].type === "gap") blocks.pop();
  return blocks;
}

export const hasSectionText = (sections) =>
  contractSections({ sections }).some((s) => !isBlank(s.body) || !isBlank(s.title));
