import { spawnSync } from 'node:child_process';

const result = spawnSync('npm', ['audit', '--omit=dev', '--json'], {
  encoding: 'utf8',
  maxBuffer: 10 * 1024 * 1024,
});

if (result.error || !result.stdout) {
  console.error('Dependency audit could not run.', result.error || result.stderr);
  process.exit(1);
}

let audit;
try {
  audit = JSON.parse(result.stdout);
} catch {
  console.error('Dependency audit returned invalid JSON.');
  process.exit(1);
}

if (audit.error || !audit.vulnerabilities) {
  console.error('Dependency audit did not return a vulnerability report.', audit.error);
  process.exit(1);
}

const blockers = Object.entries(audit.vulnerabilities).filter(([name, vulnerability]) => {
  if (!['high', 'critical'].includes(vulnerability.severity)) return false;
  // Existing Zod 3 advisory requires a separately tested major-version migration.
  const knownZodAdvisory = name === 'zod'
    && vulnerability.severity === 'high'
    && vulnerability.via.some((via) => typeof via === 'object'
      && via.url === 'https://github.com/advisories/GHSA-mrhx-c7xc-m3w5');
  return !knownZodAdvisory;
});

if (blockers.length) {
  console.error('Unaccepted high/critical production dependency advisories:');
  for (const [name, vulnerability] of blockers) console.error(`${name}: ${vulnerability.severity}`);
  process.exit(1);
}

console.log('No unaccepted high/critical production dependency advisories.');
