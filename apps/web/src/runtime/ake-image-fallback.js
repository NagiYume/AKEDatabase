export default function initialize() {
    'use strict';

    if (window.AKEImageFallback) return;

    const fallbackSource = '/icon_default_missing.png';
    const fallbackUrl = new URL(fallbackSource, window.location.href).href;
    const observedImages = new WeakSet();

    // 临时兼容表中混合大小写、实际文件全小写的情况，无法推断其他大小写组合。
    function lowercaseRetryUrl(source) {
        if (!/^https?:\/\//i.test(source)) return '';
        let url;
        try {
            url = new URL(source);
        } catch {
            return '';
        }
        if (!url.pathname.startsWith('/public/images/')) return '';
        if (url.origin !== window.location.origin) {
            const root = window.akeDataSource?.resolveImageUrl('/public/images/');
            if (!root || url.origin !== new URL(root, window.location.href).origin) return '';
        }

        const start = url.pathname.lastIndexOf('/') + 1;
        const filename = url.pathname.slice(start);
        // 保留 URL 转义序列，重试后的文件名不会再次触发转换。
        const lower = filename.replace(/%[\da-fA-F]{2}|[A-Z]/g, part => part.length === 1 ? part.toLowerCase() : part);
        if (lower === filename) return '';
        url.pathname = url.pathname.slice(0, start) + lower;
        return url.href;
    }

    function useFallback(image) {
        if (!(image instanceof HTMLImageElement)) return false;
        if (image.hasAttribute('data-no-image-fallback')) return false;

        const assignedUrl = image.src;
        const currentUrl = image.currentSrc || assignedUrl;
        if (assignedUrl === fallbackUrl || currentUrl === fallbackUrl) return false;

        image.onerror = null;
        image.removeAttribute('onerror');
        image.removeAttribute('srcset');

        const picture = image.parentElement;
        if (picture instanceof HTMLPictureElement) {
            picture.querySelectorAll('source').forEach(source => source.removeAttribute('srcset'));
        }

        image.src = lowercaseRetryUrl(currentUrl) || fallbackSource;
        return true;
    }

    function handleImageError(event) {
        if (event.target?.dataset?.akeImageFallback === 'defer') return;
        if (!useFallback(event.target)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
    }

    function observeImage(image) {
        if (!(image instanceof HTMLImageElement) || observedImages.has(image)) return;
        observedImages.add(image);
        image.addEventListener('error', handleImageError, true);

        const source = image.currentSrc || image.getAttribute('src');
        if (source && image.complete && image.naturalWidth === 0 && image.dataset.akeImageFallback !== 'defer') {
            useFallback(image);
        }
    }

    function observeImages(root) {
        if (root instanceof HTMLImageElement) observeImage(root);
        root.querySelectorAll?.('img').forEach(observeImage);
    }

    window.addEventListener('error', handleImageError, true);
    observeImages(document);

    const observer = new MutationObserver(records => {
        records.forEach(record => record.addedNodes.forEach(node => {
            if (node instanceof Element) observeImages(node);
        }));
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });

    window.AKEImageFallback = Object.freeze({ source: fallbackSource, useFallback });
}
