package com.baiyanliu.expensetracker.entity.repository;

import java.math.BigDecimal;

// what a month's expenses add up to; month is 1-12, and shared leaves out personal expenses, as the month's Each does
public record MonthTotal(int year, int month, BigDecimal total, BigDecimal shared) {}
