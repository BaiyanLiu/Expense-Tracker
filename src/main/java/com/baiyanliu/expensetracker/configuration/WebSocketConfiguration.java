package com.baiyanliu.expensetracker.configuration;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

@Component
@EnableWebSocketMessageBroker
public class WebSocketConfiguration implements WebSocketMessageBrokerConfigurer {

    public static final String MESSAGE_PREFIX = "/topic";
    private static final long HEARTBEAT_MS = 10000;

    private TaskScheduler taskScheduler;

    // lazy because the scheduler is made by the same websocket setup this class configures
    @Autowired
    void setTaskScheduler(@Lazy TaskScheduler messageBrokerTaskScheduler) {
        this.taskScheduler = messageBrokerTaskScheduler;
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/events");
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        // the server sends a heartbeat so idle connections stay open and a page notices when its connection has died.
        // None is asked of the page, since browsers slow down timers in background tabs
        registry.enableSimpleBroker(MESSAGE_PREFIX)
                .setHeartbeatValue(new long[]{HEARTBEAT_MS, 0})
                .setTaskScheduler(taskScheduler);
    }
}
