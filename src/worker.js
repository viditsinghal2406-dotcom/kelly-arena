import { runReport } from './report.js';

// No math here: it only carries a config in and a report out.
self.onmessage = (e) => {
  const { id, config } = e.data;
  self.postMessage({ id, report: runReport(config) });
};
