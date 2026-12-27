import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const FREQUENCY_WORDS = "https://raw.githubusercontent.com/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018";

/** How often words occur in subtitles, one "word count" per line. */
export const FREQUENCIES = {
  "de-frequency.txt": `${FREQUENCY_WORDS}/de/de_full.txt`,
  "en-frequency.txt": `${FREQUENCY_WORDS}/en/en_full.txt`,
};

/** Fetches every source that `folder` does not hold yet, by its file name. */
export async function downloadAll(folder, sources) {
  mkdirSync(folder, { recursive: true });
  await Promise.all(Object.entries(sources).map(([name, url]) => download(join(folder, name), url)));
}

async function download(path, url) {
  if (existsSync(path)) {
    return;
  }
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url}: ${response.status}`);
  }
  writeFileSync(path, Buffer.from(await response.arrayBuffer()));
}
