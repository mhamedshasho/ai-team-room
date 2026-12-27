// Build dist/AI-Team-Room.exe (Windows x64) from any OS.
// Usage: npm install && npm run build:exe
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const staging = join(root, "dist", "build-exe");
const bundle = join(staging, "bundle.cjs");
const output = join(root, "dist", "AI-Team-Room.exe");

function run(command, args) {
  console.log("+", command, args.join(" "));
  execFileSync(command, args, { stdio: "inherit", cwd: root, shell: process.platform === "win32" });
}
function tool(name) {
  const local = join(root, "node_modules", ".bin", name);
  return existsSync(local) ? local : null;
}

await rm(staging, { recursive: true, force: true });
await mkdir(staging, { recursive: true });
await cp(join(root, "src"), join(staging, "src"), { recursive: true });
// playwright-core stays as real files inside the .exe snapshot: it reads
// its own package.json/browsers.json at runtime, so bundling it breaks it.
await cp(
  join(root, "node_modules", "playwright-core"),
  join(staging, "node_modules", "playwright-core"),
  { recursive: true },
);
await writeFile(
  join(staging, "package.json"),
  JSON.stringify(
    {
      name: "ai-team-room-exe",
      private: true,
      pkg: {
        scripts: ["node_modules/playwright-core/lib/**/*.js"],
        assets: [
          "node_modules/playwright-core/package.json",
          "node_modules/playwright-core/browsers.json",
          "node_modules/playwright-core/lib/**/*",
        ],
      },
    },
    null,
    2,
  ),
);

// Embed the page: a single-file .exe has no public/ folder beside it.
const html = await readFile(join(root, "public", "index.html"), "utf8");
await writeFile(
  join(staging, "src", "public-html.js"),
  `export const PUBLIC_HTML = ${JSON.stringify(html)};\n`,
);

// Embed all skills so the .exe room has them without a skills/ folder.
const skillDirs = await readdir(join(root, "skills"), { withFileTypes: true });
const skills = [];
for (const entry of skillDirs) {
  if (!entry.isDirectory()) continue;
  const text = await readFile(join(root, "skills", entry.name, "SKILL.md"), "utf8");
  const front = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const field = (name) => front?.[1].match(new RegExp(`^${name}:\\s*(.+)$`, "m"))?.[1]?.trim() ?? "";
  const body = (front?.[2] ?? text).trim();
  skills.push({
    id: entry.name,
    name: field("name") || entry.name,
    description: field("description"),
    title: body.match(/^#\s+(.+)$/m)?.[1]?.trim() || entry.name,
    text: body,
  });
}
skills.sort((a, b) => (a.id === "website-making" ? -1 : b.id === "website-making" ? 1 : a.id.localeCompare(b.id)));
await writeFile(
  join(staging, "src", "skills-data.js"),
  `export const SKILLS_DATA = ${JSON.stringify(skills)};\n`,
);
console.log(`Embedded ${skills.length} skills`);

const esbuild = tool("esbuild");
if (esbuild) {
  run(esbuild, [
    join(staging, "src", "entry-exe.js"),
    "--bundle", "--platform=node", "--format=cjs", "--external:playwright-core",
    `--outfile=${bundle}`,
  ]);
} else {
  run("npx", ["-y", "esbuild", join(staging, "src", "entry-exe.js"),
    "--bundle", "--platform=node", "--format=cjs", "--external:playwright-core",
    `--outfile=${bundle}`]);
}

const pkg = tool("pkg");
const pkgArgs = [bundle, "--config", join(staging, "package.json"), "--targets", "node22-win-x64", "--output", output];
if (pkg) run(pkg, pkgArgs);
else run("npx", ["-y", "@yao-pkg/pkg", ...pkgArgs]);

console.log(`Built ${output}`);
console.log("Note: connected-accounts mode uses Edge/Chrome already installed on Windows.");
