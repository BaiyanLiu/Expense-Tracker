package com.baiyanliu.expensetracker.controller;

import org.springframework.data.repository.CrudRepository;
import org.springframework.http.ResponseEntity;

abstract class CrudController<T> {
    private final CrudRepository<T, ?> repository;

    CrudController(CrudRepository<T, ?> repository) {
        this.repository = repository;
    }

    ResponseEntity<Iterable<T>> getAll() {
        return ResponseEntity.ok(repository.findAll());
    }

    ResponseEntity<T> upsert(T entity) {
        entity = repository.save(entity);
        onUpserted(entity);
        return ResponseEntity.ok(entity);
    }

    abstract void onUpserted(T entity);
}
