// extract.js  →  node extract.js
const fs = require('fs');
const src = fs.readFileSync('app.js', 'utf8');
const lines = src.split('\n');

const startRe = /^\s*(app|router)\.(get|post|put|patch|delete|use|all)\s*\(/;
const pathRe = /presence|login|retard|absence|etudiants\/:|profile|auth|seance|notification/i;
const bodyRe = /Tentative de connexion|jwt\.sign|Presence\.|Etudiant\.|Absence|Retard/;

function blockEnd(i) {
  let depth = 0, started = false, inStr = null, inBlock = false;
  for (let j = i; j < lines.length && j < i + 400; j++) {
    const l = lines[j];
    for (let k = 0; k < l.length; k++) {
      const c = l[k], n = l[k + 1];
      if (inBlock) { if (c === '*' && n === '/') { inBlock = false; k++; } continue; }
      if (inStr) { if (c === '\\') { k++; continue; } if (c === inStr) inStr = null; continue; }
      if (c === '/' && n === '/') break;
      if (c === '/' && n === '*') { inBlock = true; k++; continue; }
      if (c === "'" || c === '"' || c === '`') { inStr = c; continue; }
      if (c === '(') { depth++; started = true; }
      else if (c === ')') depth--;
    }
    if (inStr && inStr !== '`') inStr = null;
    if (started && depth <= 0 && !inBlock) return j;
  }
  return Math.min(i + 400, lines.length - 1);
}

const mask = t => t
  .replace(/mongodb(\+srv)?:\/\/[^'"`\s]+/g, 'mongodb://***MASKED***')
  .replace(/(pass(word)?|user|auth)\s*:\s*['"`][^'"`]+['"`]/gi, '$1: "***"');

let out = [];

// 1) require + config du début
out.push('//////// REQUIRES / CONFIG ////////');
lines.forEach((l, i) => {
  if (/require\(|express\.json|cors\(|urlencoded|jwt_secret|app\.use\(\s*(express|cors)/.test(l) && i < 400)
    out.push(`${i + 1}: ${l}`);
});

// 2) les routes concernées
out.push('\n//////// ROUTES ////////');
let count = 0;
for (let i = 0; i < lines.length; i++) {
  if (!startRe.test(lines[i])) continue;
  const end = blockEnd(i);
  const text = lines.slice(i, end + 1).join('\n');
  const head = lines.slice(i, i + 3).join(' ');
  if (pathRe.test(head) || bodyRe.test(text)) {
    out.push(`\n// ===== app.js lignes ${i + 1}-${end + 1} =====\n${text}`);
    count++;
    i = end;
  }
}

fs.writeFileSync('extracted-routes.txt', mask(out.join('\n')), 'utf8');
console.log(`✅ ${count} routes extraites → extracted-routes.txt`);