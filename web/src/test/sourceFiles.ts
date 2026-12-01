import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

/** Vitest runs from web/ (npm scripts); jsdom gives import.meta.url an http scheme. */
export const SRC_DIR = resolve(process.cwd(), 'src')

const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.css', '.html']

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return walk(path)
    return SOURCE_EXTENSIONS.some((ext) => entry.name.endsWith(ext)) ? [path] : []
  })
}

/** Paths relative to web/src, sorted, for every source file in the tree. */
export function listSourceFiles(): string[] {
  return walk(SRC_DIR)
    .map((path) => relative(SRC_DIR, path))
    .sort()
}

export function readSource(relativePath: string): string {
  return readFileSync(join(SRC_DIR, relativePath), 'utf8')
}
