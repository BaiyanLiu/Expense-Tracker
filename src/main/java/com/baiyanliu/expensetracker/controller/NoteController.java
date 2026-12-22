package com.baiyanliu.expensetracker.controller;

import com.baiyanliu.expensetracker.entity.Note;
import com.baiyanliu.expensetracker.entity.repository.NoteRepository;
import com.baiyanliu.expensetracker.messaging.LiveUpdates;
import lombok.extern.java.Log;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@Log
@RequestMapping("/api/note")
@RestController
public class NoteController extends CrudController<Note> {
    private final LiveUpdates liveUpdates;

    @Autowired
    private NoteController(NoteRepository noteRepository, LiveUpdates liveUpdates) {
        super(noteRepository);
        this.liveUpdates = liveUpdates;
    }

    @GetMapping("/all")
    public ResponseEntity<Iterable<Note>> getAllNotes() {
        log.info("getAllNotes");
        return getAll();
    }

    @PostMapping
    public ResponseEntity<Note> createNote(@RequestBody Note note) {
        log.info("createNote - " + note);
        validate(note);
        return upsert(note);
    }

    @PutMapping
    public ResponseEntity<Note> updateNote(@RequestBody Note note) {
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
        liveUpdates.noteSaved(note);
    }
}
