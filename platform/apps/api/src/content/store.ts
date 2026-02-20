import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { CourseCatalog, CourseContent } from "@aipf/core";

export type ContentStore = {
  catalog: CourseCatalog;
  getCourseBySlug: (slug: string) => CourseContent | null;
};

async function readJsonFile<T>(filePath: string): Promise<T> {
  const raw = await readFile(filePath, "utf8");
  return JSON.parse(raw) as T;
}

export async function loadContentStore(contentDir?: string): Promise<ContentStore> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const baseDir = contentDir ?? path.resolve(here, "../../../../content/v1");

  const catalogPath = path.join(baseDir, "catalog.json");
  const catalog = await readJsonFile<CourseCatalog>(catalogPath);

  const coursesBySlug = new Map<string, CourseContent>();
  for (const course of catalog.courses) {
    const coursePath = path.join(baseDir, `course.${course.slug}.json`);
    const full = await readJsonFile<CourseContent>(coursePath);
    coursesBySlug.set(full.slug, full);
  }

  return {
    catalog,
    getCourseBySlug: (slug) => coursesBySlug.get(slug) ?? null
  };
}
