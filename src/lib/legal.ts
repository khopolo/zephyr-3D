// Legal documents: one Markdown file per document in src/content/legal/ (edit the wording there).
// Frontmatter: title, short (footer/list name), effective, status ('approved' | 'draft'), approvedBy?, order, summary.
import type { MarkdownInstance } from 'astro';

export interface LegalMeta {
  title: string;
  short: string;
  effective: string;
  status: 'approved' | 'draft';
  approvedBy?: string;
  order: number;
  summary: string;
}

const files = import.meta.glob<MarkdownInstance<LegalMeta>>('../content/legal/*.md', { eager: true });

export const legalDocs = Object.entries(files)
  .map(([path, mod]) => ({ slug: path.split('/').pop()!.replace(/\.md$/, ''), ...mod }))
  .sort((a, b) => a.frontmatter.order - b.frontmatter.order);

export const legalHref = (slug: string) => `/legal/${slug}/`;
