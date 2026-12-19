package com.baiyanliu.expensetracker.controller;

import com.baiyanliu.expensetracker.entity.CategoryRepository;
import com.baiyanliu.expensetracker.entity.Expense;
import com.baiyanliu.expensetracker.entity.repository.ExpenseRepository;
import com.baiyanliu.expensetracker.entity.repository.MonthTotal;
import com.baiyanliu.expensetracker.entity.repository.NameUse;
import com.baiyanliu.expensetracker.expense.ExpenseImportService;
import com.baiyanliu.expensetracker.expense.ExpenseImportService.ImportException;
import com.baiyanliu.expensetracker.expense.ExpenseImportService.ImportResult;
import com.baiyanliu.expensetracker.expense.ExpenseImportService.ImportRow;
import com.baiyanliu.expensetracker.messaging.MessageFactory;
import lombok.extern.java.Log;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.hateoas.EntityModel;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Log
@RequestMapping("/api/expense")
@RestController
public class ExpenseController extends CrudController<Expense> {
    private final ExpenseRepository expenseRepository;
    private final CategoryRepository categoryRepository;
    private final ExpenseImportService expenseImportService;
    private final MessageFactory messageFactory;

    @Autowired
    private ExpenseController(ExpenseRepository expenseRepository, CategoryRepository categoryRepository,
                              ExpenseImportService expenseImportService, MessageFactory messageFactory) {
        super(expenseRepository, "expenses");
        this.expenseRepository = expenseRepository;
        this.categoryRepository = categoryRepository;
        this.expenseImportService = expenseImportService;
        this.messageFactory = messageFactory;
    }

    @GetMapping("/all")
    public ResponseEntity<Map<String, Map<String, List<Expense>>>> getAllExpenses() {
        log.info("getAllExpenses");
        return getAll();
    }

    // the page loads the years it shows, rather than every expense ever
    @GetMapping
    public ResponseEntity<List<Expense>> getExpenses(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                                     @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        log.info("getExpenses - " + from + " to " + to);
        return ResponseEntity.ok(expenseRepository.findByDateBetween(from, to));
    }

    // every month's totals, for the year headers and the credit carried between months, without loading every expense
    @GetMapping("/totals")
    public ResponseEntity<List<MonthTotal>> getMonthTotals() {
        log.info("getMonthTotals");
        return ResponseEntity.ok(expenseRepository.getMonthTotals());
    }

    public record PastName(String name, Long categoryId) {}

    // names used before, most recently used first, each with the category it was last saved under.
    // Names that differ only in case count as one, keeping the latest spelling
    @GetMapping("/names")
    public ResponseEntity<List<PastName>> getPastNames() {
        log.info("getPastNames");
        // newest first from the database, so the first use of each name is its latest
        Map<String, PastName> latest = new LinkedHashMap<>();
        for (NameUse use : expenseRepository.getNameUsesNewestFirst()) {
            String name = use.name().trim();
            if (!name.isEmpty()) {
                latest.putIfAbsent(name.toLowerCase(), new PastName(name, use.categoryId()));
            }
        }
        return ResponseEntity.ok(List.copyOf(latest.values()));
    }

    // how many expenses a category has, for the question before merging it
    @GetMapping("/count")
    public ResponseEntity<Long> countExpenses(@RequestParam long categoryId) {
        log.info("countExpenses - " + categoryId);
        return ResponseEntity.ok(expenseRepository.countByCategoryId(categoryId));
    }

    @PostMapping
    public ResponseEntity<EntityModel<Expense>> createExpense(@RequestBody Expense expense) {
        log.info("createExpense - " + expense);
        // always a new expense; an id sent along would otherwise be read as an update of a row that isn't there
        expense.setId(0);
        validate(expense);
        return upsert(expense);
    }

    @PutMapping
    public ResponseEntity<EntityModel<Expense>> updateExpense(@RequestBody Expense expense) {
        log.info("updateExpense - " + expense);
        // e.g. deleted in another tab while its form was open here
        if (!expenseRepository.existsById(expense.getId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Expense not found");
        }
        validate(expense);
        return upsert(expense);
    }

    // the page checks these too, but the server shouldn't store an expense that can't be shown or totalled
    private void validate(Expense expense) {
        String name = expense.getName() == null ? "" : expense.getName().trim();
        if (expense.getDate() == null || expense.getAmount() == null || name.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "An expense needs a date, a name and an amount");
        }
        if (name.length() > Expense.MAX_NAME_LENGTH) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Name can't be longer than " + Expense.MAX_NAME_LENGTH + " characters");
        }
        expense.setName(name);
        // a category can be merged away while a form is still open on it
        if (expense.getCategoryId() == null || !categoryRepository.existsById(expense.getCategoryId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Category not found");
        }
    }

    @Override
    void onUpserted(Expense expense) {
        messageFactory.createMessage(expense);
    }

    @PostMapping("/import")
    public ResponseEntity<Map<String, Integer>> importExpenses(@RequestBody List<ImportRow> rows) {
        log.info("importExpenses - " + (rows == null ? 0 : rows.size()) + " rows");
        ImportResult result = expenseImportService.importExpenses(rows);
        // sent once the import is saved, so pages that reload on the message see everything
        result.createdCategories().forEach(messageFactory::createMessage);
        messageFactory.createImportedMessage(result.expenses().size());
        return ResponseEntity.ok(Map.of("imported", result.expenses().size()));
    }

    // the page shows the reason, e.g. which row was wrong
    @ExceptionHandler(ImportException.class)
    public ResponseEntity<Map<String, String>> onImportFailed(ImportException e) {
        return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
    }

    @DeleteMapping
    public ResponseEntity<Long> deleteExpense(@RequestBody long id) {
        log.info("deleteExpense - " + id);
        expenseRepository.deleteById(id);
        messageFactory.createDeletedMessage(id);
        return ResponseEntity.ok(id);
    }
}
