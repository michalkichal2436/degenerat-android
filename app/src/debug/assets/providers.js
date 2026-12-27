const url = provider === 'youtube' ? 'https://www.youtube.com/watch?v=rrF1HOVfF5M' : 'https://streamable.com/3gl33c';
const socket = new WebSocket('wss://viewer.invalid/socket.io/');
socket.emit('get-initial-state', {playlist:[{title:provider,url:[{src:url}]}]});
const log = (...args) => console.log('TEST: ' + provider + ' ' + args.join(' '));
window.addEventListener('DOMContentLoaded', () => {
    let tested = false;
    function render(playing) {
        renderReactPlayer(document.querySelector('.rp-ui__player'), {
            url, width:'100%', height:'100%', playing, volume:0.6, muted:false, playsinline:true,
            controls:false, loop:false, pip:false,
            config:{youtube:{playerVars:{rel:0,controls:0,disablekb:1,modestbranding:1,listType:'playlist',start:0}}},
            onReady:()=>log('ready'), onPlay:()=>log('play'), onPause:()=>log('pause'),
            onError:e=>log('error',e?.data ?? e), onDuration:v=>log('duration',v),
            onProgress:p=>{
                log('progress',p.playedSeconds);
                if (!tested && p.playedSeconds > 2) {
                    tested = true;
                    log('request pause');
                    render(false);
                    setTimeout(() => {log('request resume'); render(true);}, 4500);
                }
            }
        });
    }
    render(true);
});
