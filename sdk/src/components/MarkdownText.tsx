import React from "react";
import CourseLinkChip from "./CourseLinkChip";
import { isApprovedLinkHref } from "../services/approvedLinks";
import { useWidget } from "../context/WidgetContext";

/**
 * Minimal, dependency-free markdown renderer for assistant replies.
 * Supports paragraphs, headings, (nested) bullet/numbered lists, GFM tables,
 * **bold**, *italic* / _italic_, `code` and [links](https://...). Approved links
 * render as styled links/chips instead of plain text links.
 */

const INLINE_PATTERN =
  /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([\s\S]+?)\*\*|`([^`]+)`|(?<![\w*])\*([^*\s][^*]*?)\*(?![\w*])|(?<![\w_])_([^_\s][^_]*?)_(?![\w_])/g;

function renderInline(text: string, keyPrefix: string, domains?: readonly string[]): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let n = 0;

  for (const match of text.matchAll(INLINE_PATTERN)) {
    const index = match.index ?? 0;
    if (index > last) nodes.push(text.slice(last, index));
    const key = `${keyPrefix}-${n++}`;
    const [, linkText, href, bold, code, italicStar, italicUnderscore] = match;

    if (linkText !== undefined) {
      nodes.push(
        isApprovedLinkHref(href, domains) ? (
          <CourseLinkChip key={key} href={href} domains={domains}>
            {renderInline(linkText, key, domains)}
          </CourseLinkChip>
        ) : (
          match[0]
        )
      );
    } else if (bold !== undefined) {
      nodes.push(<strong key={key}>{renderInline(bold, key, domains)}</strong>);
    } else if (code !== undefined) {
      nodes.push(<code key={key}>{code}</code>);
    } else {
      nodes.push(<em key={key}>{renderInline(italicStar ?? italicUnderscore ?? "", key, domains)}</em>);
    }
    last = index + match[0].length;
  }

  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

/** Inline text where each line becomes a line break. */
function renderLines(lines: string[], keyPrefix: string, domains?: readonly string[]): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  lines.forEach((line, i) => {
    if (i > 0) out.push(<br key={`${keyPrefix}-br-${i}`} />);
    out.push(...renderInline(line.trim(), `${keyPrefix}-${i}`, domains));
  });
  return out;
}

interface ListNode {
  ordered: boolean;
  items: { lines: string[]; children: ListNode[] }[];
}

const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const TABLE_ROW = /^\s*\|(.+)\|\s*$/;
const TABLE_SEP = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/;

function splitTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function renderTable(
  header: string[],
  rows: string[][],
  key: string,
  domains?: readonly string[]
): React.ReactNode {
  return (
    <div key={key} className="mento-md-table-wrap">
      <table className="mento-md-table">
        <thead>
          <tr>
            {header.map((cell, i) => (
              <th key={`${key}-h-${i}`}>{renderInline(cell, `${key}-h-${i}`, domains)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={`${key}-r-${r}`}>
              {row.map((cell, c) => (
                <td key={`${key}-r-${r}-${c}`}>{renderInline(cell, `${key}-r-${r}-${c}`, domains)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function renderList(list: ListNode, key: string, domains?: readonly string[]): React.ReactNode {
  const Tag = list.ordered ? "ol" : "ul";
  return (
    <Tag key={key}>
      {list.items.map((item, i) => (
        <li key={`${key}-${i}`}>
          {renderLines(item.lines, `${key}-${i}`, domains)}
          {item.children.map((child, c) => renderList(child, `${key}-${i}-${c}`, domains))}
        </li>
      ))}
    </Tag>
  );
}

export default function MarkdownText({ text }: { text: string }) {
  const { config } = useWidget();
  const domains = config.approvedLinkDomains;
  const blocks: React.ReactNode[] = [];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let i = 0;
  let b = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    const heading = line.match(/^#{1,6}\s+(.*)$/);
    if (heading) {
      blocks.push(
        <p key={`b${b++}`} className="mento-md-heading">
          <strong>{renderInline(heading[1], `h${b}`, domains)}</strong>
        </p>
      );
      i++;
      continue;
    }

    // GFM table: header row + separator, then body rows.
    if (TABLE_ROW.test(line) && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
      const header = splitTableCells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && TABLE_ROW.test(lines[i])) {
        const cells = splitTableCells(lines[i]);
        rows.push(header.map((_, idx) => cells[idx] ?? ""));
        i++;
      }
      blocks.push(renderTable(header, rows, `b${b++}`, domains));
      continue;
    }

    if (LIST_ITEM.test(line)) {
      // Collect the whole list, building nesting from indentation.
      const first = line.match(LIST_ITEM)!;
      const root: ListNode = { ordered: /\d/.test(first[2]), items: [] };
      const stack: { indent: number; list: ListNode }[] = [{ indent: first[1].length, list: root }];

      while (i < lines.length) {
        const current = lines[i];
        const m = current.match(LIST_ITEM);

        if (m) {
          const indent = m[1].length;
          const ordered = /\d/.test(m[2]);
          while (stack.length > 1 && indent < stack[stack.length - 1].indent) stack.pop();

          let top = stack[stack.length - 1];
          if (indent > top.indent && top.list.items.length > 0) {
            const child: ListNode = { ordered, items: [] };
            top.list.items[top.list.items.length - 1].children.push(child);
            top = { indent, list: child };
            stack.push(top);
          }
          top.list.items.push({ lines: [m[3]], children: [] });
          i++;
        } else if (current.trim() && /^\s+/.test(current) && !heading) {
          // Indented continuation of the previous item.
          const top = stack[stack.length - 1].list;
          top.items[top.items.length - 1]?.lines.push(current);
          i++;
        } else if (!current.trim() && i + 1 < lines.length && LIST_ITEM.test(lines[i + 1])) {
          i++; // blank line between items of the same list
        } else {
          break;
        }
      }

      blocks.push(renderList(root, `b${b++}`, domains));
      continue;
    }

    // Paragraph: consecutive non-empty, non-list, non-heading, non-table lines.
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !LIST_ITEM.test(lines[i]) &&
      !/^#{1,6}\s+/.test(lines[i]) &&
      !(TABLE_ROW.test(lines[i]) && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]))
    ) {
      para.push(lines[i]);
      i++;
    }
    const paraKey = `b${b++}`;
    blocks.push(<p key={paraKey}>{renderLines(para, paraKey, domains)}</p>);
  }

  return <div className="mento-markdown">{blocks}</div>;
}
