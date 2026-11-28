import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { VIEWABLE_ASSET_EXTENSIONS } from "./safeAssets";

type Permission = string | { identifier: string; allow?: unknown[]; deny?: unknown[] };

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

const tauriConf = readJson<{
  app: { security: { csp: unknown; devCsp?: unknown } };
}>("src-tauri/tauri.conf.json");

const capability = readJson<{ permissions: Permission[] }>(
  "src-tauri/capabilities/default.json",
);

function scoped(identifier: string): { allow?: unknown[]; deny?: unknown[] } {
  const found = capability.permissions.find(
    (permission) => typeof permission !== "string" && permission.identifier === identifier,
  );
  if (found === undefined || typeof found === "string") {
    throw new Error(`missing scoped permission ${identifier}`);
  }
  return found;
}

describe("tauri security configuration", () => {
  it("ships a content security policy without inline or remote scripts", () => {
    const csp = tauriConf.app.security.csp as Record<string, string>;
    expect(csp).toBeTypeOf("object");
    expect(csp["script-src"]).toBe("'self'");
    expect(csp["object-src"]).toBe("'none'");
    expect(csp["default-src"]).toBe("'self'");
  });

  it("denies file writes into OS autostart locations", () => {
    const deny = JSON.stringify(scoped("fs:scope").deny ?? []);
    expect(deny).toContain("$HOME/Library/LaunchAgents/**");
    expect(deny).toContain("$HOME/AppData/**");
  });

  it("lets the opener launch only viewable asset types", () => {
    const allow = (scoped("opener:allow-open-path").allow ?? []) as {
      path: string;
    }[];
    expect(allow.length).toBe(VIEWABLE_ASSET_EXTENSIONS.length * 2);
    for (const entry of allow) {
      const extension = entry.path.split(".").pop() ?? "";
      expect(
        VIEWABLE_ASSET_EXTENSIONS.includes(extension.toLowerCase()),
        entry.path,
      ).toBe(true);
    }
  });
});
