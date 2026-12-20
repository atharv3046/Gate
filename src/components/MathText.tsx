import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import remarkGfm from 'remark-gfm';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';

interface MathTextProps {
  content: string;
  inline?: boolean;
  className?: string;
}

export function MathText({ content, inline = false, className = '' }: MathTextProps) {
  const wrapperClass = inline
    ? `rich-text rich-inline ${className}`.trim()
    : `rich-text ${className}`.trim();

  return (
    <div className={wrapperClass}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          [rehypeKatex, { strict: false, throwOnError: false }],
          [rehypeHighlight, { detect: false }],
        ]}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
