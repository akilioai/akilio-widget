import { memo } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import rehypeRaw from 'rehype-raw';
import remarkGfm from 'remark-gfm';

function formatRawLinks(value: string): string {
  const urlRegex =
    /(?<!]\(|]\(<|href=["']|src=["'])(https?:\/\/[^\s<>"')]+)(?![^[]*\]\))/g;
  return value.replace(urlRegex, (url) => {
    const cleanUrl = url.replace(/[.,;:!?]+$/g, '');
    const trailing = url.slice(cleanUrl.length);
    return `[${cleanUrl}](${cleanUrl})${trailing}`;
  });
}

/** * Keep source markers inline by converting: * [source 3] -> [3](#source-3) * You can later map this href to real source targets. */
function formatSourceRefs(value: string): string {
  return value.replace(/\[source\s+(\d+)\]/gi, (_match, index) => {
    return `[\`${index}\`](#source-${index})`;
  });
}

function preprocessContent(content: string): string {
  const withLinks = formatRawLinks(content);
  return formatSourceRefs(withLinks);
}

export const MarkdownAnswer = memo(function MarkdownAnswer({
  content,
}: {
  content: string;
}) {
  return (
    <ReactMarkdown rehypePlugins={[rehypeHighlight]} remarkPlugins={[remarkGfm]}>
      {preprocessContent(content)}
    </ReactMarkdown>
  );
});
