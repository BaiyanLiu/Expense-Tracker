import {useEffect, useRef} from "react";
import {Client} from "@stomp/stompjs";

const RECONNECT_DELAY_MS = 2000;

// matches the heartbeat in WebSocketConfiguration
const HEARTBEAT_MS = 10000;

// one websocket connection for every topic; each message goes to the handler for the topic it arrived on.
// Changes made while the connection was down are missed, so onReconnect is called to load everything again
export const useLiveUpdates = (handlers: {[topic: string]: (payload: any) => void}, onReconnect: () => void): void => {
    // the connection outlives a render, so it looks up the latest handlers
    const latest = useRef({handlers, onReconnect});
    latest.current = {handlers, onReconnect};

    useEffect(() => {
        let wasClosed = false;
        const client = new Client({
            brokerURL: `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}/events`,
            reconnectDelay: RECONNECT_DELAY_MS,
            heartbeatIncoming: HEARTBEAT_MS,
            heartbeatOutgoing: 0,
            // the server's heartbeats can come up to two intervals apart, so only a longer silence means it's gone
            heartbeatToleranceMultiplier: 3,
            // reconnects at once when the heartbeats stop, rather than waiting for a server that's gone to say goodbye
            discardWebsocketOnCommFailure: true,
            onConnect: () => {
                Object.keys(latest.current.handlers).forEach(topic =>
                    client.subscribe(topic, message => latest.current.handlers[topic](JSON.parse(message.body))));
                if (wasClosed) {
                    wasClosed = false;
                    latest.current.onReconnect();
                }
            },
            onWebSocketClose: () => wasClosed = true,
        });
        client.activate();
        return () => {
            client.deactivate();
        };
    }, [])
}
