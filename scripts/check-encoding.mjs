import fs from "node:fs";
import path from "node:path";
import { TextDecoder } from "node:util";

const ROOT = process.cwd();

const INCLUDE_EXTENSIONS = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
  ".css", ".html", ".json"
]);

const EXCLUDED_DIRS = new Set([
  "node_modules", "dist", "build", ".git",
  "coverage", "backups"
]);

const EXCLUDED_NAME_PATTERNS = [
  /\.backup(?:[-_.]|$)/i,
  /\.bak$/i,
  /\.old$/i
];

const SUSPICIOUS_PATTERNS = [
  /Ã[\u00A0-\u00FF]/g,
  /Â[\u00A0-\u00FF]/g,
  /â€[\u0080-\u00FF]/g,
  /ðŸ[\u0080-\u00FF]/g,
  /ï¿½/g,
  /\uFFFD/g
];

function shouldExclude(name) {
  return EXCLUDED_DIRS.has(name) ||
    name.toLowerCase().startsWith("backup-") ||
    name.toLowerCase().startsWith("src.backup-") ||
    EXCLUDED_NAME_PATTERNS.some(pattern => pattern.test(name));
}

function collectFiles(directory) {
  const files = [];

  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (shouldExclude(entry.name)) continue;

    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...collectFiles(fullPath));
    } else if (
      INCLUDE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())
    ) {
      files.push(fullPath);
    }
  }

  return files;
}

const files = collectFiles(ROOT).filter(file => path.relative(ROOT, file) !== path.join("scripts", "check-encoding.mjs"));
const findings = [];
const decoder = new TextDecoder("utf-8", { fatal: true });

for (const file of files) {
  const relativePath = path.relative(ROOT, file);
  const buffer = fs.readFileSync(file);

  let content;

  try {
    content = decoder.decode(buffer);
  } catch {
    findings.push({
      file: relativePath,
      line: 1,
      reason: "Archivo con secuencia UTF-8 inválida"
    });
    continue;
  }

  const lines = content.split(/\r?\n/);

  lines.forEach((line, index) => {
    for (const pattern of SUSPICIOUS_PATTERNS) {
      pattern.lastIndex = 0;

      if (pattern.test(line)) {
        findings.push({
          file: relativePath,
          line: index + 1,
          reason: "Posible texto con codificación dañada"
        });
        break;
      }
    }
  });
}

console.log("SETII Encoding Guard 2.0");
console.log(`Archivos inspeccionados: ${files.length}`);

if (findings.length === 0) {
  console.log("RESULTADO: OK - no se detectaron anomalías.");
  process.exit(0);
}

console.error(`RESULTADO: ERROR - ${findings.length} hallazgo(s):`);

for (const finding of findings) {
  console.error(`- ${finding.file}:${finding.line}`);
  console.error(`  ${finding.reason}`);
}

process.exit(1);
