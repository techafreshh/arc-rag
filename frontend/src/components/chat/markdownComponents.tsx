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
  // Mirror the fence language from the child <code className> so the
  // parity barrel carries the same visible label as Markdown.tsx.
  let language = "text";
  const codeChild = Array.isArray(props?.children) ? props.children[0] : props?.children;
  const className =
    codeChild && typeof codeChild === "object" && typeof (codeChild as any)?.props?.className === "string"
      ? (codeChild as any).props.className
      : "";
  const langMatch = /language-([\w-]+)/.exec(className);
  if (langMatch) {
    language = langMatch[1];
  }
  return (
    <div className="md-code" data-testid="code-block">
      <span data-testid="code-language" className="md-code-lang" aria-hidden="true">{language}</span>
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
