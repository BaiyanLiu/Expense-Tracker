package com.baiyanliu.expensetracker;

import com.baiyanliu.expensetracker.entity.CategoryRepository;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.messaging.converter.MappingJackson2MessageConverter;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;

import java.lang.reflect.Type;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

// over a real websocket, since the page removes a deleted expense only when this message arrives
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class LiveUpdatesTest {
    private static final int MAX_ATTEMPTS = 20;

    @LocalServerPort private int port;
    @Autowired private TestRestTemplate rest;
    @Autowired private CategoryRepository categoryRepository;

    @Test
    void tellsPagesAboutSavedAndDeletedExpenses() throws Exception {
        WebSocketStompClient client = new WebSocketStompClient(new StandardWebSocketClient());
        client.setMessageConverter(new MappingJackson2MessageConverter());
        try {
            StompSession session = client.connectAsync("ws://localhost:" + port + "/events", new StompSessionHandlerAdapter() {})
                    .get(5, TimeUnit.SECONDS);
            BlockingQueue<JsonNode> saved = subscribe(session, "/topic/expense");
            BlockingQueue<JsonNode> deleted = subscribe(session, "/topic/expense/deleted");

            long categoryId = categoryRepository.findByNameIgnoreCase("Dining").orElseThrow().getId();
            Map<String, Object> lunch = Map.of("date", "2025-05-05", "name", "Lunch", "categoryId", categoryId, "amount", 12.5);
            JsonNode expense = repeatUntilReceived(saved, () -> rest.postForEntity("/api/expense", lunch, String.class)).get("expense");
            assertThat(expense.get("name").asText()).isEqualTo("Lunch");
            assertThat(expense.get("date").asText()).isEqualTo("2025-05-05");

            long id = expense.get("id").asLong();
            JsonNode message = repeatUntilReceived(deleted,
                    () -> rest.exchange("/api/expense", HttpMethod.DELETE, new HttpEntity<>(id), String.class));
            assertThat(message.get("id").asLong()).isEqualTo(id);
        } finally {
            client.stop();
        }
    }

    private BlockingQueue<JsonNode> subscribe(StompSession session, String topic) {
        BlockingQueue<JsonNode> messages = new LinkedBlockingQueue<>();
        session.subscribe(topic, new StompFrameHandler() {
            @Override
            public Type getPayloadType(StompHeaders headers) {
                return JsonNode.class;
            }

            @Override
            public void handleFrame(StompHeaders headers, Object payload) {
                messages.add((JsonNode) payload);
            }
        });
        return messages;
    }

    // the server doesn't say when a subscription has started, so the first change may come too early to be sent
    private JsonNode repeatUntilReceived(BlockingQueue<JsonNode> messages, Runnable change) throws InterruptedException {
        for (int i = 0; i < MAX_ATTEMPTS; i++) {
            change.run();
            JsonNode message = messages.poll(250, TimeUnit.MILLISECONDS);
            if (message != null) {
                return message;
            }
        }
        throw new AssertionError("No live update arrived");
    }
}
