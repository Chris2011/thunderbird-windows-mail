// Build script for the Windows Mail Dock add-on.
//
//   node scripts/build.mjs             release build into dist/
//   node scripts/build.mjs --dev       development build (includes dev scenarios)
//   node scripts/build.mjs --package   release build + artifacts/*.xpi + source zip + theme zip
//   (combine with --dev for a development package, used for screenshots)
//
// The experiment script must be a single classic script, so the TypeScript
// modules are bundled with esbuild. Output is not minified to keep it
// reviewable for addons.thunderbird.net.

import { build } from "esbuild";
import { zipSync } from "fflate";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const artifacts = join(root, "artifacts");
const dev = process.argv.includes("--dev");
const pack = process.argv.includes("--package");

const manifest = JSON.parse(readFileSync(join(root, "static", "manifest.json"), "utf8"));
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
if (manifest.version !== pkg.version) {
  throw new Error(`Version mismatch: manifest.json ${manifest.version} vs package.json ${pkg.version}`);
}

rmSync(dist, { recursive: true, force: true });
cpSync(join(root, "static"), dist, { recursive: true });

const common = {
  bundle: true,
  format: "iife",
  target: "firefox128",
  charset: "utf8",
  legalComments: "none",
  minifySyntax: true, // removes dead code such as `if (__DEV__)` in release builds
  define: { __DEV__: dev ? "true" : "false" },
  loader: { ".css": "text" },
  logLevel: "info",
};

await build({ ...common, entryPoints: [join(root, "src", "background.ts")], outfile: join(dist, "background.js") });
await build({ ...common, entryPoints: [join(root, "src", "options.ts")], outfile: join(dist, "options", "options.js") });
await build({
  ...common,
  entryPoints: [join(root, "src", "experiment", "index.ts")],
  outfile: join(dist, "experiment", "implementation.js"),
  banner: { js: `/* Windows Mail Dock ${manifest.version} - bundled from src/experiment (see source archive). */` },
});

console.log(`Built ${dev ? "development" : "release"} version ${manifest.version} into dist/`);

if (pack) {
  mkdirSync(artifacts, { recursive: true });
  // Fixed timestamp so the same sources always give the same archive
  const zipOptions = { level: 9, mtime: "2000-01-01T00:00:00Z" };
  const name = `windows-mail-dock-${manifest.version}${dev ? "-dev" : ""}`;

  const collect = (dir, base, files = {}) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) collect(full, base, files);
      else files[relative(base, full).split(sep).join("/")] = readFileSync(full);
    }
    return files;
  };

  // Add-on package: contents of dist/ at the archive root
  writeFileSync(join(artifacts, `${name}.xpi`), zipSync(collect(dist, dist), zipOptions));

  // Source archive for the add-on review (bundled code requires sources + build steps)
  const source = {};
  for (const item of ["src", "static", "scripts", "theme"]) collect(join(root, item), root, source);
  for (const file of ["package.json", "package-lock.json", "tsconfig.json", "README.md"]) {
    if (existsSync(join(root, file))) source[file] = readFileSync(join(root, file));
  }
  writeFileSync(join(artifacts, `${name}-source.zip`), zipSync(source, zipOptions));

  // Standalone theme (userChrome.css / userContent.css + installer) for use without the add-on
  const theme = collect(join(root, "theme"), join(root, "theme"));
  if (existsSync(join(root, "..", "LICENSE"))) theme.LICENSE = readFileSync(join(root, "..", "LICENSE"));
  const themeName = `windows-mail-look-theme-${manifest.version}`;
  if (!dev) writeFileSync(join(artifacts, `${themeName}.zip`), zipSync(theme, zipOptions));

  console.log(`Packaged artifacts/${name}.xpi, artifacts/${name}-source.zip${dev ? "" : ` and artifacts/${themeName}.zip`}`);
}
