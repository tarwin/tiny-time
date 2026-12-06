// Ask Apple's on-device model (macOS 26 with Apple Intelligence) for CSS. It
// gets an outline of the sheet and your CSS, and answers with rules to add.
// The model is small and its context is about 4,000 tokens, so both are
// trimmed: classes and a few words of text, comments taken out.

export async function aiAvailable() {
  try { return (await tiny.macos.ai.availability()) === 'available'; } catch { return false; }
}

/** the sheet as indented "div.class: text" lines; table rows past the first two left out */
export function outline(root: Element) {
  const lines: string[] = [];
  const walk = (el: Element, depth: number) => {
    if (lines.length > 140) return;
    const cls = [...el.classList].map((c) => '.' + c).join('');
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent!.trim()).join(' ').trim();
    lines.push('  '.repeat(depth) + el.tagName.toLowerCase() + cls + (own ? ': ' + own.slice(0, 30) : ''));
    let rows = 0;
    for (const c of el.children) {
      if (c.tagName === 'TR' && ++rows > 2) continue;
      walk(c, depth + 1);
    }
  };
  walk(root, 0);
  return lines.join('\n');
}

const INSTRUCTIONS = `You write CSS for a printed invoice. The invoice is the element .sheet, white paper; 1px is 1pt.
Answer with CSS rules only: no explanation, no markdown, no code fences.
Start every selector with .sheet so it wins over the built-in style.
Use only class names from the outline. var(--ink-accent) is the user's accent colour.
Only add rules for what was asked; don't restate rules that already exist.`;

const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*\n+/g, '\n').trim();

/** CSS rules to add for the request; throws when the answer isn't usable CSS */
export async function askForCss(request: string, sheet: Element, current: string) {
  const mine = stripComments(current).slice(-3000);
  const prompt = `Invoice outline:\n${outline(sheet)}\n\nThe user's CSS so far:\n${mine || '(none)'}\n\nRequest: ${request}`;
  const raw = await tiny.macos.ai.generate(prompt, { instructions: INSTRUCTIONS });
  const css = String(raw).replace(/^\s*```(?:css)?\s*/i, '').replace(/```\s*$/, '').trim();
  const check = new CSSStyleSheet();
  check.replaceSync(css);
  if (!check.cssRules.length) throw new Error('That answer wasn’t CSS. Try saying it another way.');
  return css;
}
