const DOWNLOAD_CONCURRENCY = 8;
const MAX_FILES = 1000;
const MAX_BYTES = 500 * 1024 * 1024;
const downloadDateFormat = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit'
});

function archiveFilename(name) {
    const { year, month, day } = Object.fromEntries(
        downloadDateFormat.formatToParts().map(({ type, value }) => [type, value])
    );
    const safeName = name.replace(/[<>:"\/\\|?*\u0000-\u001f]/g, '-');
    return `akedata-${safeName}-${year}${month}${day}.zip`;
}

export function exceedsAssetDownloadLimit(count, bytes) {
    return count > MAX_FILES || bytes > MAX_BYTES;
}

export function createAssetBulkDownload(dialog, { t, formatBytes, fileUrl, saveBlob, signal }) {
    const title = dialog.querySelector('[data-bulk-title]');
    const scope = dialog.querySelector('[data-bulk-scope]');
    const recursive = dialog.querySelector('[data-bulk-recursive]');
    const estimate = dialog.querySelector('[data-bulk-estimate]');
    const warning = dialog.querySelector('[data-bulk-warning]');
    const limitHelp = dialog.querySelector('[data-bulk-limit-help]');
    const progress = dialog.querySelector('[data-bulk-progress]');
    const status = dialog.querySelector('[data-bulk-status]');
    const cancel = dialog.querySelector('[data-bulk-cancel]');
    const confirm = dialog.querySelector('[data-bulk-confirm]');
    const canSaveToDisk = window.top === window && typeof window.showSaveFilePicker === 'function';
    const number = new Intl.NumberFormat();
    let selection = null;
    let request = null;
    let committing = false;

    function updateEstimate() {
        const { count, bytes } = selection;
        const overLimit = exceedsAssetDownloadLimit(count, bytes);
        const params = { count: number.format(count), size: formatBytes(bytes) };
        estimate.textContent = t('bulk.estimate', params, `预计 ${params.count} 个文件，约 ${params.size}`);
        title.textContent = overLimit ? t('bulk.limitTitle', null, '超出下载限制，请求被拒绝') : t('bulk.title', null, '批量下载');
        confirm.hidden = overLimit;
        confirm.disabled = overLimit || !count || Boolean(request);
        warning.hidden = overLimit;
        limitHelp.hidden = !overLimit;
    }

    function close() {
        request?.abort();
        if (dialog.open) dialog.close();
        selection = null;
    }

    async function download() {
        if (request || !selection) return;
        const { archiveName, files, count, bytes, entryPath = file => 'assets/' + file.path } = selection;
        if (!count || exceedsAssetDownloadLimit(count, bytes)) return;
        const filename = archiveFilename(archiveName);

        const controller = new AbortController();
        request = controller;
        const { signal: downloadSignal } = controller;
        confirm.disabled = true;
        progress.max = count;
        progress.value = 0;
        progress.hidden = false;
        status.textContent = t('downloading', null, '下载中');
        let sink;
        let blobWriter;
        let fileFailure;
        try {
            // The picker must open in the confirmation click's user activation.
            const handle = canSaveToDisk ? await window.showSaveFilePicker({
                suggestedName: filename,
                types: [{ description: 'ZIP', accept: { 'application/zip': ['.zip'] } }]
            }) : null;
            downloadSignal.throwIfAborted();
            const entries = [...files()];
            const blobs = new Array(entries.length);
            let cursor = 0;
            let done = 0;
            let downloadedBytes = 0;
            async function downloadFiles() {
                while (!downloadSignal.aborted && cursor < entries.length) {
                    const index = cursor++;
                    const file = entries[index];
                    try {
                        const response = await fetch(fileUrl(file), { signal: downloadSignal });
                        if (!response.ok) throw new Error(`HTTP ${response.status}`);
                        const blob = await response.blob();
                        downloadSignal.throwIfAborted();
                        downloadedBytes += blob.size;
                        if (exceedsAssetDownloadLimit(count, downloadedBytes)) {
                            selection.bytes = downloadedBytes;
                            controller.abort();
                            return;
                        }
                        blobs[index] = blob;
                        progress.value = ++done;
                        const params = { done: number.format(done), count: number.format(count) };
                        status.textContent = t('bulk.downloadProgress', params, `已下载 ${params.done} / ${params.count} 个文件`);
                    } catch (error) {
                        if (!downloadSignal.aborted) {
                            fileFailure = new Error(`${file.path} · ${error.message}`, { cause: error });
                            controller.abort(fileFailure);
                        }
                        return;
                    }
                }
            }
            await Promise.all(Array.from({ length: Math.min(count, DOWNLOAD_CONCURRENCY) }, downloadFiles));
            downloadSignal.throwIfAborted();
            status.textContent = t('bulk.preparing', null, '正在准备 ZIP');
            progress.value = 0;
            const { BlobReader, BlobWriter, ZipWriter } = await import('@zip.js/zip.js/lib/zip-core-native.js');
            downloadSignal.throwIfAborted();
            sink = handle ? await handle.createWritable() : null;
            downloadSignal.throwIfAborted();
            if (!sink) blobWriter = new BlobWriter('application/zip');
            const zip = new ZipWriter(sink || blobWriter, { level: 0, useWebWorkers: false });
            for (const [index, file] of entries.entries()) {
                await zip.add(entryPath(file), new BlobReader(blobs[index]), { signal: downloadSignal });
                blobs[index] = null;
                progress.value = index + 1;
                const params = { done: number.format(index + 1), count: number.format(count) };
                status.textContent = t('bulk.progress', params, `已打包 ${params.done} / ${params.count} 个文件`);
            }
            const archive = await zip.close(undefined, { preventClose: Boolean(sink) });
            downloadSignal.throwIfAborted();
            committing = true;
            cancel.disabled = true;
            if (sink) await sink.close();
            else saveBlob(archive, filename);
            if (dialog.open) dialog.close();
            selection = null;
            window.showToast?.(t('bulk.complete', null, 'ZIP 已生成'), 'success');
        } catch (error) {
            const output = sink || blobWriter?.writable;
            await output?.abort().catch(() => {});
            if (dialog.open && (fileFailure || !downloadSignal.aborted)) {
                if (error.name === 'AbortError' && !fileFailure) {
                    status.textContent = '';
                } else {
                    const message = (fileFailure || error).message;
                    status.textContent = t('bulk.failed', { message }, `批量下载失败：${message}`);
                }
            }
        } finally {
            request = null;
            committing = false;
            cancel.disabled = false;
            progress.hidden = true;
            if (selection) {
                if (exceedsAssetDownloadLimit(selection.count, selection.bytes)) status.textContent = '';
                updateEstimate();
            }
        }
    }

    confirm.addEventListener('click', download, { signal });
    cancel.addEventListener('click', close, { signal });
    dialog.addEventListener('cancel', event => {
        event.preventDefault();
        if (!committing) close();
    }, { signal });

    return {
        open(options) {
            if (request || dialog.open) return;
            selection = options;
            scope.textContent = selection.scope;
            recursive.hidden = !selection.recursive;
            status.textContent = '';
            const countWarning = t('bulk.warning', null, '批量下载可能包含大量文件，并占用较多流量和磁盘空间。');
            warning.textContent = canSaveToDisk ? countWarning : countWarning + ' ' +
                t('bulk.bufferWarning', null, '浏览器需要先生成整个 ZIP，大批量下载可能受可用内存限制。');
            updateEstimate();
            dialog.showModal();
        },
        close
    };
}
