export default function initialize() {
(() => {
    if (window.akeDataWorker) return;

    let workerUrl = null;
    // Parallelize overlapping large responses only. Keep a single parser on
    // low-core or memory-constrained devices to limit structured clone peaks.
    const limit = navigator.hardwareConcurrency >= 4 && (navigator.deviceMemory ?? 4) > 2 ? 2 : 1;
    const parsers = new Set();
    let sequence = 0;

    function createWorker() {
        if (!window.Worker) return null;
        try {
            if (!workerUrl) {
                const source = `
                    self.onmessage = function (event) {
                        const { id, text } = event.data || {};
                        try {
                            const value = JSON.parse(String(text || '').replace(/("id"\\s*:\\s*)(-?\\d{16,})(?=\\s*[,}])/g, '$1"$2"'));
                            self.postMessage({ id, value });
                        } catch (error) {
                            self.postMessage({ id, error: error && error.message || String(error) });
                        }
                    };
                `;
                workerUrl = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
            }
            const worker = new Worker(workerUrl);
            const pending = new Map();
            const parser = { worker, pending };
            worker.onmessage = event => {
                const task = pending.get(event.data?.id);
                if (!task) return;
                pending.delete(event.data.id);
                if (event.data.error) task.reject(new Error(event.data.error));
                else task.resolve(event.data.value);
            };
            worker.onerror = worker.onmessageerror = error => {
                pending.forEach(task => task.reject(error.error || new Error('数据 Worker 执行失败')));
                pending.clear();
                worker.terminate();
                parsers.delete(parser);
            };
            parsers.add(parser);
            return parser;
        } catch {
            return null;
        }
    }

    function parse(text) {
        let active;
        for (const parser of parsers) {
            if (!active || parser.pending.size < active.pending.size) active = parser;
        }
        if (parsers.size < limit && (!active || active.pending.size > 0)) {
            active = createWorker() || active;
        }
        if (!active) return Promise.resolve().then(() => JSON.parse(String(text || '').replace(/("id"\s*:\s*)(-?\d{16,})(?=\s*[,}])/g, '$1"$2"')));
        const { worker, pending } = active;
        return new Promise((resolve, reject) => {
            const id = ++sequence;
            pending.set(id, { resolve, reject });
            try {
                worker.postMessage({ id, text });
            } catch (error) {
                pending.delete(id);
                reject(error);
            }
        });
    }

    window.akeDataWorker = Object.freeze({ parse });
})();
}
