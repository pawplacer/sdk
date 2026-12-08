import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const sources = ["README.md", "CHANGELOG.md"];
const outDir = "tmp/snippets";
const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

let count = 0;
for (const source of sources) {
  const text = readFileSync(source, "utf8");
  for (const match of text.matchAll(
    /^```(?:ts|typescript)\n([\s\S]*?)^```$/gm,
  )) {
    const line = text.slice(0, match.index).split("\n").length;
    writeFileSync(
      `${outDir}/${source.replace(".md", "")}-line-${line}.ts`,
      match[1],
    );
    count += 1;
  }
}

const result = spawnSync(
  process.execPath,
  [tsc, "--noEmit", "-p", "tsconfig.examples.json"],
  {
    stdio: "inherit",
  },
);
if (result.status !== 0) process.exit(result.status ?? 1);
console.log(
  `Typechecked ${count} TypeScript blocks from ${sources.join(" and ")}, plus examples/, against dist.`,
);
