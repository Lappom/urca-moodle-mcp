import type { Cheerio, CheerioAPI } from "cheerio";
import type { AnyNode, Element } from "domhandler";

const NOISE = [
  "script", "style", "noscript", "svg", "template", "button", "select", "input", "textarea",
  ".sr-only", ".visually-hidden", ".accesshide", "[aria-hidden=true]", "[hidden]", "[data-toggle=popover]",
  "[id^=cmt-tmpl]", ".showcommentsnonjs", ".comment-ctrl .comment-area", ".tertiary-navigation", ".activity-navigation", ".simplesearchform", "#format-tiles-js-config",
].join(",");

/** Convertit le contenu principal d'une page Moodle en Markdown compact. */
export function toMarkdown($: CheerioAPI, root: Cheerio<AnyNode>, baseUrl: URL): string {
  const copy = root.clone();
  copy.find(NOISE).remove();

  const inline = (nodes: AnyNode[]): string => nodes.map(render).join("");
  const render = (node: AnyNode): string => {
    if (node.type === "text") return node.data.replace(/\s+/g, " ");
    if (node.type !== "tag") return "";
    const el = node as Element;
    const inner = () => inline(el.children);
    const flat = () => inner().replace(/\s+/g, " ").trim();
    switch (el.name) {
      case "br": return "\n";
      case "hr": return "\n\n---\n\n";
      case "h1": case "h2": case "h3": case "h4": case "h5": case "h6": {
        const title = flat();
        return title ? `\n\n${"#".repeat(Number(el.name[1]))} ${title}\n\n` : "";
      }
      case "strong": case "b": { const t = flat(); return t ? `**${t}**` : " "; }
      case "a": {
        const text = flat();
        const href = resolve(el.attribs.href, baseUrl);
        if (!href) return text;
        return text ? `[${text}](${href})` : "";
      }
      case "img": { const alt = el.attribs.alt?.trim(); return alt && !/\bicon\b/.test(el.attribs.class ?? "") ? `[image : ${alt}]` : ""; }
      case "pre": return `\n\n\`\`\`\n${$(el).text().trim()}\n\`\`\`\n\n`;
      case "li": { const t = inner().trim().replace(/\n{2,}/g, "\n").replace(/\n/g, "\n  "); return t ? `\n- ${t}` : ""; }
      case "ul": case "ol": return `\n${inner()}\n`;
      case "tr": {
        const cells = $(el).children("th,td").toArray().map((c) => inline(c.children).replace(/\s+/g, " ").trim());
        return cells.some(Boolean) ? `\n| ${cells.join(" | ")} |` : "";
      }
      case "p": case "div": case "section": case "article": case "header": case "table": case "form": case "blockquote":
        return `\n${inner()}\n`;
      default: return inner();
    }
  };

  return inline(copy.toArray()).replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]+(?![ \t]*-)/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

function resolve(href: string | undefined, base: URL): string | undefined {
  if (!href || href.startsWith("#") || !URL.canParse(href, base)) return undefined;
  const url = new URL(href, base);
  return ["http:", "https:", "mailto:"].includes(url.protocol) ? url.href : undefined;
}
