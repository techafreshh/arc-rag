import { ChatImage } from "./ChatImage";
import { ChatLink } from "./ChatLink";
import { CopyButton } from "./CopyButton";

// Documentation/parity barrel for markdown element overrides. Nothing
// imports this barrel today: the canonical renderer is the dependency-free
// `Markdown.tsx` parser. These thin wrappers mirror its `md-code` /
// `CopyButton` (`testid="copy-code"`) idiom so the "only `a`/`img`"
// observation is closed with zero runtime risk. Props stay untyped (`any`)
// to avoid `ComponentsMap` friction (see ARCRAG-12).

function textOf(node: any): string {
  if (node === null || node === undefined) {
    return "";
  }
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(textOf).join("");
  }
  if (typeof node === "object" && "props" in (node as any)) {
    return textOf((node as any).props?.children);
  }
  return "";
}

// Block code: renders the same `div.md-code > pre > code` wiring as
// `Markdown.tsx` `parseBlocks`, with the optimistic `CopyButton`.
function CodeBlock(props: any) {
  const text = textOf(props?.children);
  return (
    <div className="md-code" data-testid="code-block">
      <pre>{props?.children}</pre>
      <CopyButton
        text={text}
        testid="copy-code"
        label="Copy code block"
        className="copy-button md-copy-code"
      />
    </div>
  );
}

// Inline vs fenced code: fenced nodes carry a `language-*` class and pass
// through untouched; inline nodes render as `code.md-inline-code`.
function CodeSpan(props: any) {
  const className =
    typeof props?.className === "string" ? props.className : "";
  if (className.includes("language-")) {
    return <code className={className}>{props?.children}</code>;
  }
  return <code className="md-inline-code">{props?.children}</code>;
}

export const markdownComponents = {
  a: ChatLink,
  img: ChatImage,
  pre: CodeBlock,
  code: CodeSpan,
};
