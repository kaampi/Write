/** Rebuild rich text from a small allowlist, including when opening imported backups. */
export function sanitizePrivateNoteHtml(html: string): string {
  const template = document.createElement("template");
  template.innerHTML = html;
  const output = document.createElement("div");
  const allowed = new Set(["P", "DIV", "BR", "B", "STRONG", "I", "EM", "UL", "OL", "LI", "FONT", "SPAN"]);
  const blocked = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "SVG", "MATH", "TEMPLATE"]);
  function copy(node: Node, parent: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.appendChild(document.createTextNode(node.textContent ?? ""));
      return;
    }
    if (!(node instanceof HTMLElement) || blocked.has(node.tagName)) return;
    let target = parent;
    if (allowed.has(node.tagName)) {
      const element = document.createElement(node.tagName.toLowerCase());
      if (node.tagName === "FONT" && /^[1-7]$/.test(node.getAttribute("size") ?? "")) {
        element.setAttribute("size", node.getAttribute("size")!);
      }
      // Browser editing commands sometimes use spans instead of semantic tags.
      if (node.tagName === "SPAN") {
        if (node.style.fontWeight === "bold" || node.style.fontWeight === "700") element.style.fontWeight = "bold";
        if (node.style.fontStyle === "italic") element.style.fontStyle = "italic";
        if (/^(x-small|small|medium|large|x-large|xx-large|xxx-large)$/.test(node.style.fontSize)) {
          element.style.fontSize = node.style.fontSize;
        }
      }
      parent.appendChild(element);
      target = element;
    }
    for (const child of node.childNodes) copy(child, target);
  }
  for (const child of template.content.childNodes) copy(child, output);
  return output.textContent?.trim() ? output.innerHTML : "";
}

export function privateNoteHasContent(html: string): boolean {
  return Boolean(sanitizePrivateNoteHtml(html));
}
