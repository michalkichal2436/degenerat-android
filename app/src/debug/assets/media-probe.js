(() => {
    if (window === top || location.ancestorOrigins[0] !== 'https://viewer.invalid') return;
    let attempts = 0;
    const timer = setInterval(() => {
        const v = document.querySelector('video');
        console.log('TEST: ' + location.host + location.pathname + ' ' + (v ?
            [v.currentTime,v.paused,v.videoHeight,v.getVideoPlaybackQuality().totalVideoFrames,v.muted,v.volume,v.error?.code].join(' ') :
            'no video ' + document.body?.innerText.slice(0,100)));
        if (++attempts >= 20) clearInterval(timer);
    }, 1500);
})();
