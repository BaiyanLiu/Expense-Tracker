package com.baiyanliu.expensetracker.controller;

import com.baiyanliu.expensetracker.entity.Note;
import com.baiyanliu.expensetracker.entity.repository.NoteRepository;
import com.baiyanliu.expensetracker.messaging.MessageFactory;
import lombok.extern.java.Log;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.hateoas.EntityModel;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@Log
@RequestMapping("/api/note")
@RestController
public class NoteController extends CrudController<Note> {
    private final MessageFactory messageFactory;

    @Autowired
    private NoteController(NoteRepository noteRepository, MessageFactory messageFactory) {
        super(noteRepository, "notes");
        this.messageFactory = messageFactory;
    }

    @GetMapping("/all")
    public ResponseEntity<Map<String, Map<String, List<Note>>>> getAllNotes() {
        log.info("getAllNotes");
        return getAll();
    }

    @PostMapping
    public ResponseEntity<EntityModel<Note>> createNote(@RequestBody Note note) {
        log.info("createNote - " + note);
        validate(note);
        return upsert(note);
    }

    @PutMapping
    public ResponseEntity<EntityModel<Note>> updateNote(@RequestBody Note note) {
        log.info("updateNote - " + note);
        validate(note);
        return upsert(note);
    }

    // notes number their months 0-11, like the page does
    private void validate(Note note) {
        if (note.getMonth() < 0 || note.getMonth() > 11) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Month must be 0-11");
        }
    }

    @Override
    void onUpserted(Note note) {
        messageFactory.createMessage(note);
    }
}
