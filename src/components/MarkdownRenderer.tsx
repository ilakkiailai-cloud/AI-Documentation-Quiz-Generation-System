import React from 'react';
import ReactMarkdown from 'react-markdown';

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

export function MarkdownRenderer({ content, className = '' }: MarkdownRendererProps) {
  return (
    <div className={`space-y-4 text-[15px] leading-7 text-slate-700 ${className}`}>
      <ReactMarkdown
        components={{
          h1: ({ children }) => (
            <h1 className="border-b border-slate-200 pb-3 text-2xl font-bold tracking-tight text-slate-900">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-7 text-xl font-semibold tracking-tight text-slate-900">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-5 text-base font-semibold text-slate-800">{children}</h3>
          ),
          h4: ({ children }) => (
            <h4 className="mt-4 text-sm font-semibold text-slate-800">{children}</h4>
          ),
          p: ({ children }) => <p className="leading-7 text-slate-700">{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc space-y-1.5 pl-6 text-slate-700">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal space-y-1.5 pl-6 text-slate-700">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-7">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-slate-900">{children}</strong>
          ),
          blockquote: ({ children }) => (
            <blockquote className="rounded-lg border border-indigo-100 bg-indigo-50/50 px-4 py-3 text-slate-700">
              {children}
            </blockquote>
          ),
          code: ({ className: codeClass, children }) => {
            const isBlock = Boolean(codeClass);
            if (isBlock) {
              return (
                <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-900 p-4 font-mono text-xs leading-6 text-slate-100">
                  <code>{children}</code>
                </pre>
              );
            }
            return (
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[13px] text-indigo-700">
                {children}
              </code>
            );
          },
          hr: () => <hr className="my-6 border-slate-200" />,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
