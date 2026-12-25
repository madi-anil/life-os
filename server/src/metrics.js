const WINDOW_MS = 15 * 60 * 1000;
const MAX_SAMPLES = 5000;

export function createMetricsCollector() {
  const samples = [];

  function prune(now) {
    const cutoff = now - WINDOW_MS;
    while (samples.length > 0 && samples[0].ts < cutoff) {
      samples.shift();
    }
    if (samples.length > MAX_SAMPLES) {
      samples.splice(0, samples.length - MAX_SAMPLES);
    }
  }

  return {
    record(durationMs, statusCode, now = Date.now()) {
      samples.push({ ts: now, durationMs, isError: statusCode >= 500 });
      prune(now);
    },

    snapshot(now = Date.now()) {
      prune(now);
      const count = samples.length;
      let errors = 0;
      const durations = new Array(count);
      for (let i = 0; i < count; i += 1) {
        durations[i] = samples[i].durationMs;
        if (samples[i].isError) errors += 1;
      }
      durations.sort((a, b) => a - b);
      const p95Index = count === 0 ? 0 : Math.min(count - 1, Math.ceil(count * 0.95) - 1);
      const p95Ms = count === 0 ? 0 : Number(durations[p95Index].toFixed(2));
      const mem = process.memoryUsage();

      return {
        windowMinutes: 15,
        uptimeSeconds: Math.round(process.uptime()),
        memory: {
          rssMb: Number((mem.rss / (1024 * 1024)).toFixed(1)),
          heapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(1)),
          heapTotalMb: Number((mem.heapTotal / (1024 * 1024)).toFixed(1)),
        },
        requests: count,
        errors,
        p95LatencyMs: p95Ms,
      };
    },
  };
}
