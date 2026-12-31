import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";

/**
 * Shows text people wrote. HTML in it is shown as plain text, and pictures become links,
 * so a post cannot run code or load anything from another site.
 */
export function Markdown({ text }: { text: string }) {
  return (
    <div className="prose">
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} components={{
        h1: ({ children }) => <h3>{children}</h3>,
        h2: ({ children }) => <h3>{children}</h3>,
        h3: ({ children }) => <h4>{children}</h4>,
        a: ({ children, href }) => <a href={href} target="_blank" rel="nofollow ugc noopener noreferrer">{children}</a>,
        img: ({ alt, src }) => typeof src === "string" ? <a href={src} target="_blank" rel="nofollow ugc noopener noreferrer">{alt || "Picture"}</a> : null,
        table: ({ children }) => <div className="overflow-x-auto"><table>{children}</table></div>,
      }}>{text}</ReactMarkdown>
    </div>
  );
}
