const { setTimeout: delay } = require('node:timers/promises');

async function verifyReadiness(url, expectedRelease, fetcher = fetch, attempts = 12) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetcher(url, { signal: AbortSignal.timeout(5000), headers: { 'Cache-Control': 'no-cache' } });
      const body = await response.json();
      if (response.ok && body.success === true && body.services?.database === 'healthy'
        && (!expectedRelease || body.release === expectedRelease)) return;
    } catch { /* A restarting process is allowed to retry within the bounded window. */ }
    if (attempt + 1 < attempts) await delay(3000);
  }
  throw new Error('API database readiness or release identity verification failed.');
}

if (require.main === module) {
  verifyReadiness(process.argv[2], process.argv[3]).then(() => console.log('API database readiness and requested release verified.'))
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { verifyReadiness };
