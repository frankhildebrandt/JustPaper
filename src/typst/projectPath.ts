import {
  joinRoot,
  normalizeFsPath,
  normalizeProjectRelative,
} from "../projectPath";

/**
 * Returns the image href to display for a Typst `#image` path. A leading "/"
 * means the project root and becomes an absolute path under `projectRoot`;
 * escapes return undefined. Other hrefs, or an unknown root, pass through.
 */
export function typstImageHref(
  src: string,
  projectRoot: string | undefined,
): string | undefined {
  const path = normalizeFsPath(src);
  if (projectRoot === undefined || !path.startsWith("/")) {
    return src;
  }
  const relative = normalizeProjectRelative(path.replace(/^\/+/, ""));
  if (relative === undefined) {
    return undefined;
  }
  return joinRoot(projectRoot, relative);
}
