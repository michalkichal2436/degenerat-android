// The mobile embed can remain on its initial Play screen even with autoplay enabled.
// Only start once. Manual interaction gives control back to the embed.
const observer = new MutationObserver(prepare);
const kick = location.hostname === 'player.kick.com';
let level = Number(new URLSearchParams(location.search).get('dgVolume') ?? 60) / 100;
if (!(level >= 0 && level <= 1)) level = 0.6;
let useAppLevel = true;
const timers = new WeakMap();
function followLevel(event) {
    const video = event.target;
    if (!useAppLevel || !(video instanceof HTMLVideoElement) || timers.has(video)) return;
    if (Math.abs(video.volume - level) < 0.001 && video.muted === (level === 0)) return;
    // Twitch can restore a different level when the live video replaces the preview.
    timers.set(video, setTimeout(() => {
        timers.delete(video);
        if (useAppLevel && video.isConnected) sound(video);
    }, 120));
}
document.addEventListener('volumechange', followLevel, true);
document.addEventListener('playing', followLevel, true);
window.addEventListener('message', event => {
    if (event.source !== parent || event.origin !== location.ancestorOrigins[0] ||
        event.data?.kind !== 'dg-volume' || !Number.isFinite(event.data.volume)) return;
    level = Math.min(1, Math.max(0, event.data.volume / 100));
    useAppLevel = true;
    document.querySelectorAll('video').forEach(sound);
});
const limit = setTimeout(stop, 25000);
let attempt;
function stop() {
    observer.disconnect();
    clearTimeout(limit);
    clearTimeout(attempt);
    document.removeEventListener('playing', playing, true);
}
function sound(video) {
    if (Math.abs(video.volume - level) >= 0.001) video.volume = level;
    if (video.muted !== (level === 0)) video.muted = level === 0;
}
function playing(event) {
    if (event.target instanceof HTMLVideoElement) {
        sound(event.target);
        stop();
    }
}
function prepare() {
    const video = document.querySelector('video');
    if (!video || !video.paused || attempt) return;
    if (kick) {
        sound(video);
        attempt = setTimeout(() => {
            if (!video.isConnected) { attempt = null; prepare(); return; }
            if (video.paused) video.play().catch(() => {});
        }, 800);
        return;
    }
    const play = document.querySelector('button[data-a-target="player-overlay-play-button"]');
    if (!play) return;
    attempt = setTimeout(() => {
        if (!play.isConnected || !video.isConnected) { attempt = null; prepare(); return; }
        if (!video.paused || !play.getClientRects().length) return;
        sound(video);
        play.click();
        observer.disconnect();
    }, 850);
}
function manual() { useAppLevel = false; stop(); }
document.addEventListener('pointerdown', manual, true);
document.addEventListener('keydown', manual, true);
document.addEventListener('playing', playing, true);
observer.observe(document, {childList:true, subtree:true});
