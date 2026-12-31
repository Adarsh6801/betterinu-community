export const categories = {
  general: { name: "General", about: "Introductions, news and anything on your mind." },
  doubts: { name: "Doubts", about: "Stuck on something? Ask, and the Betterinu team will help." },
  career: { name: "Career", about: "Jobs, resumes, switching roles and growing at work." },
  interview: { name: "Interviews", about: "Questions you were asked and how it went." },
  projects: { name: "Projects", about: "Show what you are building and get feedback." },
  resources: { name: "Resources", about: "Courses, articles and tools worth sharing." },
} as const;

export type Category = keyof typeof categories;
export const categoryNames = Object.keys(categories) as Category[];
export const isCategory = (value: unknown): value is Category => categoryNames.includes(value as Category);

/** Turns "React, Node js" into ["react", "node-js"]. */
export const parseTags = (text: string) => [...new Set(text.split(",").map((tag) => tag.trim().toLowerCase().replace(/\s+/g, "-")).filter(Boolean))];

/** The first words of a post, without its Markdown marks. */
export function excerpt(body: string, length = 220) {
  const text = body.replace(/```[^\n]*\n?/g, " ").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/^\s*(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "").replace(/[*`~|]/g, "").replace(/\s+/g, " ").trim();
  return text.length > length ? `${text.slice(0, length).trimEnd()}…` : text;
}
