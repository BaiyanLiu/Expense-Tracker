package com.baiyanliu.expensetracker.entity.repository;

import com.baiyanliu.expensetracker.entity.Expense;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.CrudRepository;
import org.springframework.data.rest.core.annotation.RepositoryRestResource;

import java.time.LocalDate;
import java.util.List;

@RepositoryRestResource(exported = false)
public interface ExpenseRepository extends CrudRepository<Expense, Long> {
    // both ends included
    List<Expense> findByDateBetween(LocalDate from, LocalDate to);

    long countByCategoryId(Long categoryId);

    @Query("select new com.baiyanliu.expensetracker.entity.repository.MonthTotal(" +
            "year(e.date), month(e.date), sum(e.amount), sum(case when e.personal then 0 else e.amount end)) " +
            "from Expense e group by year(e.date), month(e.date)")
    List<MonthTotal> getMonthTotals();

    // only the columns the name suggestions need, so it stays small however many expenses there are.
    // Newest first; of two on the same day, the one saved later
    @Query("select new com.baiyanliu.expensetracker.entity.repository.NameUse(e.name, e.categoryId) " +
            "from Expense e where e.name is not null and e.date is not null order by e.date desc, e.id desc")
    List<NameUse> getNameUsesNewestFirst();
}
