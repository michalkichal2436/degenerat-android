(() => {
    let n = 0;
    const timer = setInterval(() => {
        const video = document.querySelector('video');
        const status = video ? [video.paused ? 'paused' : 'playing', video.muted ? 'muted' : 'unmuted',
            'volume', video.volume, 'time', video.currentTime.toFixed(2), 'video', video.videoHeight,
            'audioBytes', video.webkitAudioDecodedByteCount].join(' ') : 'no video';
        console.log('TEST: ' + location.host + ' ' + status);
        if (++n === 24) clearInterval(timer);
    }, 2500);
})();
