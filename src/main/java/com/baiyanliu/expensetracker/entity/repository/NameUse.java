package com.baiyanliu.expensetracker.entity.repository;

// one expense's name and category, for the name suggestions
public record NameUse(String name, Long categoryId) {}
