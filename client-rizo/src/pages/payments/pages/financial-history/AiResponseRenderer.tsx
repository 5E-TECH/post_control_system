import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// AI javobini boy (rangli, haqiqiy jadvalli) markdown sifatida ko'rsatadi.
// react-markdown xom HTML'ni render QILMAYDI (XSS xavfsiz).

/**
 * `index.css` dagi `@media (max-width: 900px)` qoidasi har qanday jadvalni
 * kartaga aylantiradi (th yashiriladi, td grid bo'ladi). AI jadvallarida
 * `data-cell` yorliqlari yo'q — shu sabab ≤ 900 da ham oddiy jadval
 * ko'rinishi `!` bilan qaytariladi (o'ralgan blok o'zi gorizontal aylanadi).
 */
const MD_TR = "max-[900px]:border-b-0!";
const MD_TH = "max-[900px]:table-cell!";
const MD_TD =
  "max-[900px]:table-cell! max-[900px]:border-b-0! max-[900px]:px-3! max-[900px]:py-1.5! max-[900px]:text-xs! max-[900px]:text-bp-text! before:hidden!";

const AiResponseRenderer: React.FC<{ text: string }> = ({ text }) => {
  return (
    <div className="text-sm leading-relaxed text-bp-text">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }: any) => (
            <h1 className="mt-2 mb-1 text-base font-bold text-bp-brand-ink">
              {children}
            </h1>
          ),
          h2: ({ children }: any) => (
            <h2 className="mt-2 mb-1 text-sm font-bold text-bp-brand-ink">
              {children}
            </h2>
          ),
          h3: ({ children }: any) => (
            <h3 className="mt-1.5 mb-0.5 text-sm font-semibold text-bp-text">
              {children}
            </h3>
          ),
          p: ({ children }: any) => <p className="my-1.5">{children}</p>,
          strong: ({ children }: any) => (
            <strong className="font-bold text-bp-text">
              {children}
            </strong>
          ),
          em: ({ children }: any) => (
            <em className="italic text-bp-muted">{children}</em>
          ),
          ul: ({ children }: any) => (
            <ul className="list-disc pl-5 space-y-1 my-1.5">{children}</ul>
          ),
          ol: ({ children }: any) => (
            <ol className="list-decimal pl-5 space-y-1 my-1.5">{children}</ol>
          ),
          li: ({ children }: any) => (
            <li className="marker:text-bp-brand">{children}</li>
          ),
          blockquote: ({ children }: any) => (
            <blockquote className="my-2 rounded-r-bp-seg border-l-[3px] border-bp-warn bg-bp-warn-soft px-3 py-2 text-bp-text">
              {children}
            </blockquote>
          ),
          hr: () => (
            <hr className="my-2 border-bp-border" />
          ),
          code: ({ children }: any) => (
            <code className="rounded bg-bp-sub px-1 py-0.5 text-xs text-bp-brand-ink">
              {children}
            </code>
          ),
          a: ({ children, href }: any) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="text-bp-brand-ink underline hover:text-bp-link-hover"
            >
              {children}
            </a>
          ),
          table: ({ children }: any) => (
            <div className="my-2 overflow-x-auto rounded-bp-seg border border-bp-border">
              <table className="w-full text-xs border-collapse">{children}</table>
            </div>
          ),
          thead: ({ children }: any) => (
            <thead className="bg-bp-head text-bp-head-ink">
              {children}
            </thead>
          ),
          th: ({ children }: any) => (
            <th className={`bg-bp-head px-3 py-2 text-left font-semibold whitespace-nowrap ${MD_TH}`}>
              {children}
            </th>
          ),
          tbody: ({ children }: any) => <tbody>{children}</tbody>,
          tr: ({ children }: any) => (
            <tr className={`border-t border-bp-border odd:bg-bp-card even:bg-bp-strip ${MD_TR}`}>
              {children}
            </tr>
          ),
          td: ({ children }: any) => (
            <td className={`px-3 py-1.5 whitespace-nowrap text-bp-text ${MD_TD}`}>
              {children}
            </td>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
};

export default AiResponseRenderer;
