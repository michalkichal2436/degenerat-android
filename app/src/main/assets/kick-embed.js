// Runs only in the explicitly selected KickCX chat. The embed manages
// its own session. The parent receives a connection status only.
const target = location.ancestorOrigins[0];
function notify(state) { parent.postMessage('dg-' + state, target); }
window.WebSocket = new Proxy(window.WebSocket, {
    construct(Target, args, newTarget) {
        const ws = Reflect.construct(Target, args, newTarget);
        if (new URL(ws.url).hostname === 'ws-chat.kick.cx') {
            let connected = false;
            ws.addEventListener('message', event => {
                if (connected || typeof event.data !== 'string') return;
                for (const raw of event.data.split('\n')) {
                    try {
                        if (JSON.parse(raw).subscribe) {
                            connected = true;
                            notify('connected');
                            return;
                        }
                    } catch {}
                }
            });
            ws.addEventListener('close', () => { if (connected) notify('disconnected'); });
        }
        return ws;
    }
});

let codes = new Map();
function enhance(message) {
    for (const a of message.querySelectorAll('a[href]:not(.dg-link,.dg-preview,.dg-emote)')) {
        const url = webLink(a.href);
        if (!url) continue;
        a.target = '_top';
        a.rel = 'noopener noreferrer';
        a.classList.add('dg-link');
        const preview = imagePreview(url);
        if (preview) a.after(preview);
    }
    for (const img of message.querySelectorAll('img')) {
        if (img.closest('a,button,.dg-token')) continue;
        const src = webLink(img.currentSrc || img.src);
        if (!src) continue;
        const link = externalLink(src.href, 'dg-emote');
        img.replaceWith(link);
        link.append(img);
    }
    const walker = document.createTreeWalker(message, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) {
        const text = walker.currentNode;
        if (text.parentElement.closest('a,button,.emote,script,style')) continue;
        if (text.data.split(/\s+/).some(word => codes.has(word) || (word.includes('.') &&
                linkParts(word).some(p => p.href)))) nodes.push(text);
    }
    for (const text of nodes) {
        const row = renderMessage({text: text.data, name: ''}, codes);
        row.firstElementChild.remove();
        const span = document.createElement('span');
        span.className = 'dg-token';
        span.append(...row.childNodes);
        text.replaceWith(span);
    }
}
const changes = new MutationObserver(records => {
    for (const record of records) {
        for (const node of record.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE && node.matches('.dg-token,.dg-emote,.dg-preview')) continue;
            const content = node.parentElement?.closest('.message_content');
            if (content) enhance(content);
            else if (node.nodeType === Node.ELEMENT_NODE) {
                if (node.matches('.message_content')) enhance(node);
                else node.querySelectorAll('.message_content').forEach(enhance);
            }
        }
    }
});
window.addEventListener('message', e => {
    if (e.source !== parent || e.origin !== target) return;
    if (e.data?.kind === 'dg-style') {
        const root = document.documentElement;
        for (const key of ['textSize','spacing','emoteSize']) {
            if (Number.isFinite(e.data[key])) root.style.setProperty('--' + key, e.data[key] + 'px');
        }
        root.classList.toggle('amoled', !!e.data.amoled);
        return;
    }
    if (e.data?.kind !== 'dg-emotes' || !(e.data.dict instanceof Map)) return;
    codes = new Map([...e.data.dict].filter(([, emote]) =>
        [emote.src, emote.backup].every(url => /^https:\/\/cdn\.(7tv\.app|betterttv\.net)\/emote\/[a-zA-Z0-9._/-]+$/.test(url))));
    document.querySelectorAll('.message_content').forEach(enhance);
});
document.addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = 'header{display:none!important}' +
        '.dg-token .emote{position:relative;display:inline-grid;vertical-align:middle}' +
        '.message_content .dg-link{color:#a9cbff;text-decoration:underline;overflow-wrap:anywhere}' +
        '.message_content .dg-preview{display:block;width:min(100%,280px);aspect-ratio:16/9;margin:5px 0;overflow:hidden;border-radius:12px}' +
        '.message_content .dg-preview img{width:100%!important;height:100%!important;object-fit:contain}' +
        '.message_content,.message_content span,.message, .username {font-size:var(--textSize,14px)!important;line-height:calc(1.2em + var(--spacing,4px))!important}' +
        '.message_content img,.dg-token img{height:var(--emoteSize,28px)!important;width:auto!important;max-width:100%;object-fit:contain}' +
        'html.amoled,html.amoled body,html.amoled body div:not(.emote){background-color:#000!important}' +
        '.dg-token .overlay{position:absolute;left:50%;transform:translateX(-50%)}';
    document.head.append(style);
    changes.observe(document.body, {subtree:true, childList:true});
    document.querySelectorAll('.message_content').forEach(enhance);
});
