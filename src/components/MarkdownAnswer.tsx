import { memo } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';

interface HtmlNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HtmlNode[];
}

/**
 * Answers can repeat text planted in indexed content, and loading an image
 * contacts its server immediately. Show a link that customers can choose to
 * open instead.
 */
function imagesToLinks() {
  const visit = (node: HtmlNode, insideLink: boolean) => {
    node.children = node.children?.map((child) => {
      if (child.type !== 'element' || child.tagName !== 'img') {
        visit(child, insideLink || child.tagName === 'a');
        return child;
      }
      const source = String(child.properties?.src || '');
      const label = String(child.properties?.alt || '') || source;
      const text: HtmlNode = { type: 'text', value: label };
      return insideLink || !/^https?:\/\//i.test(source)
        ? text
        : {
            type: 'element',
            tagName: 'a',
            properties: { href: source },
            children: [text],
          };
    });
  };
  return (tree: HtmlNode) => visit(tree, false);
}

/** * Keep source markers inline by converting: * [source 3] -> [3](#source-3) * You can later map this href to real source targets. */
function formatSourceRefs(value: string): string {
  return value.replace(/\[source\s+(\d+)\]/gi, (_match, index) => {
    return `[\`${index}\`](#source-${index})`;
  });
}

export const MarkdownAnswer = memo(function MarkdownAnswer({
  content,
}: {
  content: string;
}) {
  return (
    <ReactMarkdown
      rehypePlugins={[imagesToLinks, rehypeHighlight]}
      remarkPlugins={[remarkGfm]}
    >
      {formatSourceRefs(content)}
    </ReactMarkdown>
  );
});
