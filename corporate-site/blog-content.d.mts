export interface BlogSection {
  heading: string;
  paragraphs: string[];
  items?: string[];
}

export interface BlogPost {
  slug: string;
  title: string;
  category: string;
  description: string;
  image: string;
  imageAlt: string;
  socialImage?: string;
  intro: string;
  sections: BlogSection[];
  date: string;
  author: string;
}

export const blogPosts: BlogPost[];
export const legacyPost: Omit<BlogPost, "intro" | "sections" | "date">;
export function readMinutes(post: BlogPost | typeof legacyPost): number;
