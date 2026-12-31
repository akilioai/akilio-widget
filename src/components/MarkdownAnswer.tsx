import { memo } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';

export interface AnswerCitation {
  /** Position in the visible source list, starting at 1. */
  position: number;
  label: string;
}
export type AnswerCitations = Map<number, AnswerCitation>;

interface HtmlNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HtmlNode[];
}

const element = (
  tagName: string,
  properties: Record<string, unknown>,
  children: HtmlNode[]
): HtmlNode => ({ type: 'element', tagName, properties, children });
const text = (value: string): HtmlNode => ({ type: 'text', value });

/** Adapt answers to a chat panel hosted on somebody else's page. */
function chatAnswer({ citations }: { citations?: AnswerCitations }) {
  const cite = (index: string): HtmlNode[] => {
    const citation = citations?.get(Number(index));
    return citation
      ? [
          element(
            'button',
            {
              type: 'button',
              className: ['source-ref'],
              dataSource: String(citation.position),
              ariaLabel: citation.label,
              title: citation.label,
            },
            [text(String(citation.position))]
          ),
        ]
      : [];
  };

  // `[source 3]` becomes a button. Markers without a listed source are removed.
  const citeText = (value: string): HtmlNode[] => {
    const nodes: HtmlNode[] = [];
    let end = 0;
    for (const match of value.matchAll(/[ \t]*\[source\s+(\d+)\]/gi)) {
      nodes.push(text(value.slice(end, match.index)), ...cite(match[1]));
      end = match.index + match[0].length;
    }
    return end ? [...nodes, text(value.slice(end))] : [text(value)];
  };

  const visit = (node: HtmlNode, insideLink: boolean) => {
    node.children = node.children?.flatMap((child): HtmlNode[] => {
      if (child.type === 'text')
        return insideLink ? [child] : citeText(child.value || '');
      if (child.type !== 'element' || child.tagName === 'code') return [child];

      if (child.tagName === 'img') {
        // Answers can repeat text planted in indexed content, and loading an
        // image contacts its server immediately. Offer a link instead.
        const source = String(child.properties?.src || '');
        const label = text(String(child.properties?.alt || '') || source);
        return insideLink || !/^https?:\/\//i.test(source)
          ? [label]
          : [element('a', { href: source, ...NEW_TAB }, [label])];
      }

      if (child.tagName === 'a') {
        const href = String(child.properties?.href || '');
        const index = /^[^\s]*#source-(\d+)$/.exec(href)?.[1];
        if (index) return cite(index);
        visit(child, true);
        // Leaving the page would close the conversation.
        if (href && !/^(#|mailto:|tel:)/i.test(href))
          child.properties = { ...child.properties, ...NEW_TAB };
        return [child];
      }

      visit(child, insideLink);
      return child.tagName === 'table'
        ? [
            element(
              'div',
              { className: ['akilio-table-scroll'], tabIndex: 0 },
              [child]
            ),
          ]
        : [child];
    });
  };
  return (tree: HtmlNode) => visit(tree, false);
}

const NEW_TAB = { target: '_blank', rel: 'noopener noreferrer' };

export const MarkdownAnswer = memo(function MarkdownAnswer({
  content,
  citations,
}: {
  content: string;
  citations?: AnswerCitations;
}) {
  return (
    <ReactMarkdown
      rehypePlugins={[[chatAnswer, { citations }], rehypeHighlight]}
      remarkPlugins={[remarkGfm]}
    >
      {content}
    </ReactMarkdown>
  );
});
