import type { ReactNode } from "react";

const INLINE = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\((?:https?:\/\/)[^)\s]+\)|https?:\/\/[^\s<]+)/g;

function inlineNodes(text: string, key: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = INLINE.exec(text)) !== null) {
    if (match.index > cursor) nodes.push(text.slice(cursor, match.index));
    const token = match[0];
    const tokenKey = `${key}-${index++}`;

    if (token.startsWith("`")) {
      nodes.push(
        <code className="md-inline-code" key={tokenKey}>
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**")) {
      nodes.push(<strong key={tokenKey}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("[")) {
      const split = token.indexOf("](");
      const label = token.slice(1, split);
      const href = token.slice(split + 2, -1);
      nodes.push(
        <a key={tokenKey} href={href} target="_blank" rel="noreferrer">
          {label}
        </a>,
      );
    } else {
      nodes.push(
        <a key={tokenKey} href={token} target="_blank" rel="noreferrer">
          {token.replace(/^https?:\/\//, "")}
        </a>,
      );
    }
    cursor = match.index + token.length;
  }

  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

/**
 * A deliberately small Markdown renderer for issue bodies, comments and
 * streamed agent replies. It builds React nodes instead of injecting HTML.
 */
export function Markdown({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let code: string[] | null = null;
  let paragraph: string[] = [];
  let list: { type: "ul" | "ol"; lines: string[] } | null = null;
  let key = 0;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const content = paragraph.join(" ");
    blocks.push(
      <p key={`p-${key++}`}>{inlineNodes(content, `p-${key}`)}</p>,
    );
    paragraph = [];
  };

  const flushList = () => {
    if (!list) return;
    const Tag = list.type;
    blocks.push(
      <Tag key={`l-${key++}`}>
        {list.lines.map((line, index) => (
          <li key={index}>{inlineNodes(line, `l-${key}-${index}`)}</li>
        ))}
      </Tag>,
    );
    list = null;
  };

  const flushAll = () => {
    flushParagraph();
    flushList();
  };

  for (const raw of lines) {
    const line = raw.trimEnd();

    if (line.startsWith("```")) {
      if (code) {
        blocks.push(
          <pre className="md-code" key={`c-${key++}`}>
            <code>{code.join("\n")}</code>
          </pre>,
        );
        code = null;
      } else {
        flushAll();
        code = [];
      }
      continue;
    }

    if (code) {
      code.push(raw);
      continue;
    }

    if (!line.trim()) {
      flushAll();
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      flushAll();
      const level = Math.min(heading[1].length + 2, 5);
      const Tag = `h${level}` as "h3" | "h4" | "h5";
      blocks.push(
        <Tag className="md-heading" key={`h-${key++}`}>
          {inlineNodes(heading[2], `h-${key}`)}
        </Tag>,
      );
      continue;
    }

    const bullet = line.match(/^\s*[-*]\s+(.*)$/);
    if (bullet) {
      flushParagraph();
      if (!list || list.type !== "ul") {
        flushList();
        list = { type: "ul", lines: [] };
      }
      list.lines.push(bullet[1]);
      continue;
    }

    const ordered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (ordered) {
      flushParagraph();
      if (!list || list.type !== "ol") {
        flushList();
        list = { type: "ol", lines: [] };
      }
      list.lines.push(ordered[1]);
      continue;
    }

    const quote = line.match(/^>\s?(.*)$/);
    if (quote) {
      flushAll();
      blocks.push(
        <blockquote key={`q-${key++}`}>
          {inlineNodes(quote[1], `q-${key}`)}
        </blockquote>,
      );
      continue;
    }

    flushList();
    paragraph.push(line.trim());
  }

  flushAll();
  if (code) {
    blocks.push(
      <pre className="md-code" key={`c-${key++}`}>
        <code>{code.join("\n")}</code>
      </pre>,
    );
  }

  return <div className={`markdown ${className}`}>{blocks}</div>;
}
