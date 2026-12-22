package com.baiyanliu.expensetracker.entity.repository;

import com.baiyanliu.expensetracker.entity.Month;
import com.baiyanliu.expensetracker.entity.Note;
import org.springframework.data.repository.CrudRepository;

public interface NoteRepository extends CrudRepository<Note, Month> {}
