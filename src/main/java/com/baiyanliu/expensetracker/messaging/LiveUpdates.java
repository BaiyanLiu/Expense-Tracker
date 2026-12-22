package com.baiyanliu.expensetracker.messaging;

import com.baiyanliu.expensetracker.configuration.WebSocketConfiguration;
import com.baiyanliu.expensetracker.entity.Category;
import com.baiyanliu.expensetracker.entity.Expense;
import com.baiyanliu.expensetracker.entity.Note;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.util.Map;

/**
 * Tells every open page about a change, over the websocket. The page's handler for each topic is in calendar.tsx.
 */
@Component
@RequiredArgsConstructor
public class LiveUpdates {
    private final SimpMessagingTemplate webSocket;

    public void expenseSaved(Expense expense) {
        send("/expense", Map.of("expense", expense));
    }

    public void expenseDeleted(long id) {
        send("/expense/deleted", Map.of("id", id));
    }

    public void expensesImported(int count) {
        send("/expense/imported", Map.of("count", count));
    }

    public void noteSaved(Note note) {
        send("/note", Map.of("note", note));
    }

    public void categorySaved(Category category) {
        send("/category", Map.of("category", category));
    }

    public void categoryMerged(long fromId, long toId) {
        send("/category/merged", Map.of("fromId", fromId, "toId", toId));
    }

    private void send(String topic, Object payload) {
        webSocket.convertAndSend(WebSocketConfiguration.MESSAGE_PREFIX + topic, payload);
    }
}
