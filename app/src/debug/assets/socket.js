if (window === top) {
    localStorage.removeItem('degenerat.viewer.v1');
    localStorage.setItem('degenerat.viewer.skipIntro','1');
    class Room extends EventTarget {
        constructor(url) {
            super();
            this.url = url;
            window.roomTest = this;
        }
        emit(name, state) {
            this.dispatchEvent(new MessageEvent('message', {data: '42' + JSON.stringify([name,state])}));
        }
    }
    const originalSocket = window.WebSocket;
    window.WebSocket = new Proxy(originalSocket, {
        construct(target, args) {
            if (args[0].includes('viewer.invalid')) return new Room(args[0]);
            const socket = new target(...args);
            if (args[0].includes('irc-ws.chat.twitch.tv')) window.twitchTest = socket;
            return socket;
        }
    });
}
