"use client";

import { useEffect, useRef, useState } from "react";
import { CopyButton } from "./CopyButton";

export interface SourceLink {
  title: string;
  url: string;
}

export interface ExtractedSources {
  prose: string;
  sources: SourceLink[];
}

const LINK_RE = /\[([^\]]+)\]\((https?:[^)\s]+)\)/g;
const BARE_URL_RE = /https?:\/\/[^\s)]+/;

function dedupeSources(sources: SourceLink[]): SourceLink[] {
  const seen = new Set<string>();
  const out: SourceLink[] = [];
  for (const source of sources) {
    const key = source.url.trim();
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push({ title: source.title.trim() || key, url: key });
  }
  return out;
}

function isSourceLine(line: string): boolean {
  const text = line.trim();
  if (text === "") {
    return false;
  }
  // Tolerate emphasis markers around the heading ("**Sources:**") and any
  // trailing description: the block is only stripped from the prose when at
  // least one URL is extracted from it, so plain prose is never eaten.
  const heading = text
    .replace(/^[*_]{1,3}/, "")
    .replace(/[*_]{1,3}:?$/, ":")
    .replace(/:[*_]{1,3}$/, ":");
  if (/^sources?:\s*$/i.test(heading)) {
    return true;
  }
  if (/^sources?:/i.test(heading)) {
    return true;
  }
  if (/^sources?:\s*(\[.+|https?:\/\/\S+)/i.test(text)) {
    return true;
  }
  // A bullet/numbered item holding only the bare label ("- Sources:",
  // "1. Source:") is trailing-block material, not a terminator.
  const item = text
    .replace(/^[-*\u2022]\s+/, "")
    .replace(/^\d+[.)]\s+/, "");
  if (item !== text) {
    const bare = item
      .replace(/^[*_]{1,3}/, "")
      .replace(/[*_]{1,3}:?$/, ":")
      .replace(/:[*_]{1,3}$/, ":");
    if (/^sources?:\s*$/i.test(bare)) {
      return true;
    }
  }
  if (/^[-*\u2022]\s*(\[.+|https?:\/\/\S+)/.test(text)) {
    return true;
  }
  if (/^\s*\d+[.)]\s*(\[.+|https?:\/\/\S+)/.test(text)) {
    return true;
  }
  if (/^\[[^\]]+\]\(https?:[^)\s]+\)$/.test(text)) {
    return true;
  }
  if (/^https?:\/\/\S+$/.test(text)) {
    return true;
  }
  return false;
}

/**
 * Split trailing "Source:"/"Sources:" material off the answer so it renders
 * once as source cards instead of duplicated prose.
 *
 * The backward scan is blank-tolerant: the natural LLM shape puts a blank
 * line between the `Sources:` heading and its bullets, so blank lines
 * inside the trailing block are skipped (the lowest block index is tracked)
 * while the strip still commits only when at least one URL is extracted.
 */
export function extractSources(text: string): ExtractedSources {
  const lines = text.split("\n");
  let end = lines.length - 1;
  while (end >= 0 && lines[end].trim() === "") {
    end -= 1;
  }
  const collected: string[] = [];
  let index = end;
  let blockStart = end + 1;
  while (index >= 0) {
    if (lines[index].trim() === "") {
      // Blank separator inside the trailing block (e.g. between the
      // heading and its bullets): keep scanning upward.
      blockStart = index;
      index -= 1;
      continue;
    }
    if (!isSourceLine(lines[index])) {
      break;
    }
    blockStart = index;
    collected.unshift(lines[index]);
    index -= 1;
  }
  if (collected.length === 0) {
    return { prose: text, sources: [] };
  }
  const sources: SourceLink[] = [];
  for (const line of collected) {
    let found = false;
    let match: RegExpExecArray | null;
    LINK_RE.lastIndex = 0;
    while ((match = LINK_RE.exec(line)) !== null) {
      sources.push({ title: match[1].trim() || match[2], url: match[2] });
      found = true;
    }
    if (!found) {
      const bare = line.match(BARE_URL_RE);
      if (bare) {
        sources.push({ title: bare[0], url: bare[0] });
      }
    }
  }
  if (sources.length === 0) {
    return { prose: text, sources: [] };
  }
  const prose = lines
    .slice(0, blockStart)
    .join("\n")
    .replace(/\s+$/, "");
  return { prose, sources: dedupeSources(sources) };
}

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

type InlineNode =
  | { kind: "text"; text: string }
  | { kind: "code"; text: string }
  | { kind: "bold"; children: InlineNode[] }
  | { kind: "link"; title: string; url: string }
  | { kind: "image"; alt: string; url: string }
  | { kind: "url"; url: string };

function parseInline(input: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  // images (https + self-contained data-URI diagrams like the offline
  // example), links, inline code, then bare URLs
  const token =
    /!\[([^\]]*)\]\((https?:[^)\s]+|data:image\/[^)\s]+)\)|\[([^\]]+)\]\((https?:[^)\s]+)\)|`([^`]+)`|(https?:\/\/[^\s)]+)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = token.exec(input)) !== null) {
    if (match.index > last) {
      nodes.push(...parseBold(input.slice(last, match.index)));
    }
    if (match[1] !== undefined && match[2] !== undefined) {
      nodes.push({ kind: "image", alt: match[1], url: match[2] });
    } else if (match[3] !== undefined && match[4] !== undefined) {
      nodes.push({ kind: "link", title: match[3], url: match[4] });
    } else if (match[5] !== undefined) {
      nodes.push({ kind: "code", text: match[5] });
    } else if (match[6] !== undefined) {
      nodes.push({ kind: "url", url: match[6] });
    }
    last = match.index + match[0].length;
  }
  if (last < input.length) {
    nodes.push(...parseBold(input.slice(last)));
  }
  return nodes;
}

function parseBold(input: string): InlineNode[] {
  const out: InlineNode[] = [];
  const bold = /\*\*([^*]+)\*\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = bold.exec(input)) !== null) {
    if (match.index > last) {
      out.push({ kind: "text", text: input.slice(last, match.index) });
    }
    out.push({ kind: "bold", children: [{ kind: "text", text: match[1] }] });
    last = match.index + match[0].length;
  }
  if (last < input.length) {
    out.push({ kind: "text", text: input.slice(last) });
  }
  return out;
}

function Lightbox({
  src,
  alt,
  onClose,
}: {
  src: string;
  alt: string;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  // Move focus into the dialog on open so keyboard users land on the
  // close control; the opener restores focus on close (see openImage).
  useEffect(() => {
    closeRef.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
      // Pin Tab onto the dialog's only focusable control: the close
      // button keeps focus so keyboard users cannot Tab behind an
      // aria-modal overlay with nothing to land on.
      if (event.key === "Tab") {
        event.preventDefault();
        closeRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      data-testid="image-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={alt ? `Image viewer: ${alt}` : "Image viewer"}
      className="md-lightbox"
      onClick={onClose}
    >
      <div
        data-testid="lightbox"
        className="md-lightbox-inner"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          ref={closeRef}
          type="button"
          data-testid="lightbox-close"
          className="md-lightbox-close"
          aria-label="Close image"
          onClick={onClose}
        >
          {"\u00D7"}
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="md-lightbox-img" />
      </div>
    </div>
  );
}

function FigureButton({
  url,
  alt,
  onOpen,
}: {
  url: string;
  alt: string;
  onOpen: (src: string, alt: string, trigger: HTMLElement) => void;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <button
      type="button"
      className="md-figure-button"
      aria-label={alt ? `Open image: ${alt}` : "Open image full size"}
      onClick={(event) => onOpen(url, alt, event.currentTarget)}
    >
      {failed ? (
        // Keep the trigger visible and keyboard-focusable when the image
        // bytes fail to load, so the lightbox stays reachable and the
        // figure keeps its dimensions instead of collapsing to 0x0.
        <span className="md-img-fallback">{alt || url}</span>
      ) : (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={url}
          alt={alt}
          className="md-img"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      )}
    </button>
  );
}

function InlineNodes({
  nodes,
  onOpenImage,
}: {
  nodes: InlineNode[];
  onOpenImage: (src: string, alt: string, trigger: HTMLElement) => void;
}) {
  return (
    <>
      {nodes.map((node, index) => {
        if (node.kind === "text") {
          return <span key={index}>{node.text}</span>;
        }
        if (node.kind === "code") {
          return (
            <code key={index} className="md-inline-code">
              {node.text}
            </code>
          );
        }
        if (node.kind === "bold") {
          return (
            <strong key={index}>
              <InlineNodes nodes={node.children} onOpenImage={onOpenImage} />
            </strong>
          );
        }
        if (node.kind === "link") {
          return (
            <a
              key={index}
              href={node.url}
              target="_blank"
              rel="noopener noreferrer"
              className="md-link"
            >
              {node.title}
            </a>
          );
        }
        if (node.kind === "url") {
          return (
            <a
              key={index}
              href={node.url}
              target="_blank"
              rel="noopener noreferrer"
              className="md-link"
            >
              {node.url}
            </a>
          );
        }
        return (
          <figure key={index} data-testid="figure" className="md-figure">
            <FigureButton
              url={node.url}
              alt={node.alt}
              onOpen={onOpenImage}
            />
            {node.alt && (
              <figcaption className="md-figcaption">{node.alt}</figcaption>
            )}
          </figure>
        );
      })}
    </>
  );
}

interface Block {
  key: string;
  node: React.ReactNode;
}

export const Markdown: React.FC<{ content: string }> = ({ content }) => {
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(
    null,
  );
  // The figure button that opened the dialog: focus returns here on close
  // (Esc, backdrop, or close button) so keyboard users keep their place.
  // The opener is captured from the click event (event.currentTarget),
  // never from document.activeElement inside the dialog, which is stale
  // by mount time.
  const openerRef = useRef<HTMLElement | null>(null);
  const { prose, sources } = extractSources(content);
  const openImage = (src: string, alt: string, trigger: HTMLElement) => {
    openerRef.current = trigger;
    setLightbox({ src, alt });
  };
  const closeLightbox = () => {
    setLightbox(null);
    const opener = openerRef.current;
    openerRef.current = null;
    if (opener && opener.isConnected) {
      opener.focus();
    }
  };

  const blocks = parseBlocks(prose, openImage);
  return (
    <div className="md-body">
      {blocks.map((block) => (
        <div key={block.key}>{block.node}</div>
      ))}
      {sources.length > 0 && (
        <div className="md-sources">
          <div data-testid="sources-heading" className="md-sources-heading">
            Sources:
          </div>
          {sources.map((source) => (
            <a
              key={source.url}
              data-testid="source-card"
              className="md-source-card"
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <svg
                className="md-source-icon md-source-globe"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                aria-hidden="true"
                focusable="false"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M3 12h18" />
                <path d="M12 3c2.5 2.6 3.9 5.7 3.9 9S14.5 18.4 12 21c-2.5-2.6-3.9-5.7-3.9-9S9.5 5.6 12 3z" />
              </svg>
              <span className="md-source-text">
                <span className="md-source-title">{source.title}</span>
                <span className="md-source-domain">{domainOf(source.url)}</span>
              </span>
              <svg
                className="md-source-icon md-source-external"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M14 4h6v6" />
                <path d="M20 4L10 14" />
                <path d="M20 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h5" />
              </svg>
            </a>
          ))}
        </div>
      )}
      {lightbox && (
        <Lightbox
          src={lightbox.src}
          alt={lightbox.alt}
          onClose={closeLightbox}
        />
      )}
    </div>
  );
};

function splitTableRow(row: string): string[] {
  return row.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
}

function isTableDelimiter(line: string): boolean {
  const cells = splitTableRow(line);
  if (cells.length === 0) {
    return false;
  }
  return cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function isTableHeader(line: string, next: string | undefined): boolean {
  return line.includes("|") && next !== undefined && isTableDelimiter(next);
}

function isHrLine(line: string): boolean {
  return /^\s{0,3}((-\s*){3,}|(_\s*){3,}|(\*\s*){3,})\s*$/.test(line);
}

function parseBlocks(
  prose: string,
  onOpenImage: (src: string, alt: string, trigger: HTMLElement) => void,
): Block[] {
  const lines = prose.split("\n");
  const blocks: Block[] = [];
  let i = 0;
  let key = 0;
  const push = (node: React.ReactNode) => {
    blocks.push({ key: `b${key++}`, node });
  };

  while (i < lines.length) {
    const line = lines[i];
    const fence = line.match(/^```(\w*)\s*$/);
    if (fence) {
      const language = fence[1] || "text";
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1; // consume closing fence when present
      const code = codeLines.join("\n");
      push(
        <div className="md-code" data-testid="code-block">
          <span data-testid="code-language" className="md-code-lang" aria-hidden="true">{language}</span>
          <pre>
            <code className={`language-${language}`}>{code}</code>
          </pre>
          <CopyButton
            text={code}
            testid="copy-code"
            label="Copy code block"
            className="copy-button md-copy-code"
          />
        </div>,
      );
      continue;
    }
    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2];
      if (level === 1) {
        push(
          <h2 className="md-h">
            <InlineNodes nodes={parseInline(text)} onOpenImage={onOpenImage} />
          </h2>,
        );
      } else {
        push(
          <h3 className="md-h">
            <InlineNodes nodes={parseInline(text)} onOpenImage={onOpenImage} />
          </h3>,
        );
      }
      i += 1;
      continue;
    }
    // PRD 7.6/5 hr: a delimiter-only line (--- / ___ / ***) renders a rule.
    // Checked before lists so spaced variants (`* * *`) are not eaten as bullets.
    if (isHrLine(line)) {
      push(<hr className="md-hr" />);
      i += 1;
      continue;
    }
    // PRD 7.6/5 blockquote: consecutive `>` lines merge into one quote.
    if (/^\s{0,3}>\s?/.test(line)) {
      const quoted: string[] = [];
      while (i < lines.length && /^\s{0,3}>\s?/.test(lines[i])) {
        quoted.push(lines[i].replace(/^\s{0,3}>\s?/, ""));
        i += 1;
      }
      push(
        <blockquote className="md-quote">
          {quoted.map((part, index) => (
            <span key={index}>
              {index > 0 && <br />}
              <InlineNodes nodes={parseInline(part)} onOpenImage={onOpenImage} />
            </span>
          ))}
        </blockquote>,
      );
      continue;
    }
    // PRD 7.6/5 pipe table: header + delimiter (`| ---`) + rows.
    if (isTableHeader(line, lines[i + 1])) {
      const header = splitTableRow(line);
      i += 2; // consume the header and its delimiter row
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim() !== "" && lines[i].includes("|")) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      push(
        <div className="md-table-wrap">
          <table className="md-table">
            <thead>
              <tr>
                {header.map((cell, index) => (
                  <th key={index} scope="col">
                    <InlineNodes nodes={parseInline(cell)} onOpenImage={onOpenImage} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex}>
                      <InlineNodes nodes={parseInline(cell)} onOpenImage={onOpenImage} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*[-*\u2022]\s+.+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*\u2022]\s+.+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*\u2022]\s+/, ""));
        i += 1;
      }
      push(
        <ul className="md-list">
          {items.map((item, index) => (
            <li key={index}>
              <InlineNodes nodes={parseInline(item)} onOpenImage={onOpenImage} />
            </li>
          ))}
        </ul>,
      );
      continue;
    }
    if (/^\s*\d+[.)]\s+.+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+.+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ""));
        i += 1;
      }
      push(
        <ol className="md-list">
          {items.map((item, index) => (
            <li key={index}>
              <InlineNodes nodes={parseInline(item)} onOpenImage={onOpenImage} />
            </li>
          ))}
        </ol>,
      );
      continue;
    }
    if (line.trim() === "") {
      i += 1;
      continue;
    }
    const paragraph: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^```/.test(lines[i]) &&
      !/^#{1,3}\s/.test(lines[i]) &&
      !/^\s{0,3}>\s?/.test(lines[i]) &&
      !isHrLine(lines[i]) &&
      !isTableHeader(lines[i], lines[i + 1]) &&
      !/^\s*[-*\u2022]\s+/.test(lines[i]) &&
      !/^\s*\d+[.)]\s+/.test(lines[i])
    ) {
      paragraph.push(lines[i]);
      i += 1;
    }
    push(
      <p className="md-p">
        {paragraph.map((part, index) => (
          <span key={index}>
            {index > 0 && <br />}
            <InlineNodes nodes={parseInline(part)} onOpenImage={onOpenImage} />
          </span>
        ))}
      </p>,
    );
  }
  return blocks;
}
