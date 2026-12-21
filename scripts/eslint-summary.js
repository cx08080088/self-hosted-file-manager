const fs = require('fs');
const path = require('path');

const reportPath = path.join(__dirname, '..', 'eslint-report-backend.json');
if (!fs.existsSync(reportPath)) {
  console.error('Report not found:', reportPath);
  process.exit(2);
}

let report;
try {
  report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
} catch (e) {
  console.error('Failed to parse JSON report:', e.message);
  process.exit(3);
}

const results = report.results || report;

function printFileSummary(r) {
  const file = r.filePath || r.filePath;
  const errors = r.errorCount || 0;
  const warnings = r.warningCount || 0;
  console.log(`${file} -> errors:${errors}, warnings:${warnings}`);
  if ((errors + warnings) > 0 && Array.isArray(r.messages)) {
    r.messages.forEach(m => {
      console.log(`  [${m.severity===2?'ERR':'WARN'}] ${m.ruleId} @${m.line}:${m.column} - ${m.message}`);
    });
  }
}

let totalFiles = 0;
let filesWithProblems = 0;
for (const r of results) {
  totalFiles++;
  if ((r.errorCount || 0) + (r.warningCount || 0) > 0) {
    filesWithProblems++;
    printFileSummary(r);
  }
}

console.log('\nSummary:');
console.log(`Total files in report: ${totalFiles}`);
console.log(`Files with problems: ${filesWithProblems}`);

// Print specifically permissions.js if present
const target = results.find(r => r.filePath && r.filePath.endsWith('utils\\permissions.js')) || results.find(r => r.filePath && r.filePath.endsWith('utils/permissions.js'));
if (target) {
  console.log('\n--- permissions.js details ---');
  printFileSummary(target);
}
