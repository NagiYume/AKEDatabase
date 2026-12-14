const escapeHtml = value => value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

const tokenPattern = /<\/?>|<[^<>]*>|&(?:amp|lt|gt|quot|apos|nbsp|#\d+|#x[\da-f]+);|[<&]/gi;
const richPattern = /<([@#][\w.-]+>|\/>|\/?(?:color|size|image|b|i|u|s|br|action)\b)/i;
export const gameImageTagPattern = /^<image="(?<path>[a-z\d_./ -]+)"\s*(?:scale=(?<scale>\d+(?:\.\d+)?)|width=(?<width>[1-9]\d*)\s+height=(?<height>[1-9]\d*))>$/i;

export function normalizeGameText(value, escapeUnknown = false) {
    return String(value ?? '').replace(tokenPattern, token => {
        if (/^&.+;$/.test(token)) return token;
        if (/^<(?:[@#][\w.-]+|\/)>$/.test(token)) return token;
        if (gameImageTagPattern.test(token)) return token;
        if (/^<\/image>$|^<action=[\w.-]+>$/i.test(token)) return '';
        if (/^<\/?[bius]>$|^<br\s*\/?>$/i.test(token)) return token;
        if (/^<\/(?:color|size)>$/i.test(token)) return '</span>';
        const color = token.match(/^<color=["']?(#[\da-f]{3,8}|[a-z]+)["']?>$/i);
        if (color) return '<span style="color:' + color[1] + '">';
        const size = token.match(/^<size=([+-]?\d+(?:\.\d+)?)%?>$/i);
        if (size) {
            const value = Number(size[1]);
            const percent = /^[+-]/.test(size[1]) ? 100 + value * 5 : token.endsWith('%>') ? value : value * 5;
            return '<span style="font-size:' + Math.max(50, Math.min(percent, 300)) + '%">';
        }
        return escapeUnknown ? escapeHtml(token) : token;
    });
}

export function gameTextHtml(value) {
    const source = normalizeGameText(value, true);
    return window.parseText ? window.parseText(source) : source;
}

export function gameTextContent(value) {
    if (typeof value !== 'string' || !richPattern.test(value)) return value;
    return window.AKEUI.fragment(gameTextHtml(value));
}

export function gamePlainText(value) {
    const source = String(value ?? '');
    if (!/[<&]/.test(source)) return source;
    const template = document.createElement('template');
    template.innerHTML = gameTextHtml(source).replace(/<br\s*\/?>/gi, '\n');
    return template.content.textContent;
}
