import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'

function formatRawLinks(value: string): string {
  const urlRegex = /(?<!\]\(|\]\(<|href=["']|src=["'])(https?:\/\/[^\s<>"')]+)(?![^[]*\]\))/g
  return value.replace(urlRegex, (url) => {
    const cleanUrl = url.replace(/[.,;:!?]+$/g, '')
    const trailing = url.slice(cleanUrl.length)
    return `[${cleanUrl}](${cleanUrl})${trailing}`
  })
}

export function MarkdownAnswer({ content }: { content: string }) {
  return (
    <ReactMarkdown rehypePlugins={[rehypeHighlight]}>
      {formatRawLinks(content)}
    </ReactMarkdown>
  )
}
