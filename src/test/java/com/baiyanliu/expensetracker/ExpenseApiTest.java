package com.baiyanliu.expensetracker;

import com.baiyanliu.expensetracker.entity.Category;
import com.baiyanliu.expensetracker.entity.CategoryRepository;
import com.baiyanliu.expensetracker.entity.Expense;
import com.baiyanliu.expensetracker.entity.repository.ExpenseRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ExpenseApiTest {
    @Autowired private MockMvc mvc;
    @Autowired private ExpenseRepository expenseRepository;
    @Autowired private CategoryRepository categoryRepository;

    private long bills;
    private long dining;

    @BeforeEach
    void setUp() {
        expenseRepository.deleteAll();
        categoryRepository.deleteAll();
        bills = categoryRepository.save(new Category("Bills", "#5b8def")).getId();
        dining = categoryRepository.save(new Category("Dining", "#e8a33d")).getId();
    }

    private Expense save(String date, String name, long categoryId, String amount, boolean personal) {
        Expense expense = new Expense(LocalDate.parse(date), name, categoryId, new BigDecimal(amount));
        expense.setPersonal(personal);
        return expenseRepository.save(expense);
    }

    private ResultActions send(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request, String json) throws Exception {
        return mvc.perform(request.contentType(MediaType.APPLICATION_JSON).content(json));
    }

    @Test
    void servesThePage() throws Exception {
        mvc.perform(get("/")).andExpect(status().isOk()).andExpect(forwardedUrl("index.html"));
        // checked for a newer version on every visit
        mvc.perform(get("/index.html")).andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-cache"));
    }

    @Test
    void loadsOneDateRangeIncludingBothEnds() throws Exception {
        save("2024-12-31", "Before", bills, "1", false);
        save("2025-01-01", "First", bills, "2", false);
        save("2025-12-31", "Last", bills, "3", false);
        save("2026-01-01", "After", bills, "4", false);

        mvc.perform(get("/api/expense").param("from", "2025-01-01").param("to", "2025-12-31"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[*].name").value(org.hamcrest.Matchers.containsInAnyOrder("First", "Last")));
    }

    @Test
    void rejectsAMissingOrUnreadableDateRange() throws Exception {
        mvc.perform(get("/api/expense").param("from", "2025-01-01")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/expense").param("from", "x").param("to", "y")).andExpect(status().isBadRequest());
    }

    @Test
    void totalsEachMonthWithSharedLeavingOutPersonal() throws Exception {
        save("2025-03-01", "Rent", bills, "100.10", false);
        save("2025-03-15", "Gift", dining, "20.05", true);
        save("2025-03-20", "Refund", dining, "-0.15", false);
        save("2025-04-02", "Coffee", dining, "4.50", false);

        mvc.perform(get("/api/expense/totals"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[?(@.month == 3)].year").value(2025))
                .andExpect(jsonPath("$[?(@.month == 3)].total").value(120.0))
                .andExpect(jsonPath("$[?(@.month == 3)].shared").value(99.95))
                .andExpect(jsonPath("$[?(@.month == 4)].shared").value(4.5));
    }

    @Test
    void suggestsEachNameOnceWithItsLatestSpellingAndCategory() throws Exception {
        save("2025-01-01", "starbucks", bills, "5", false);
        save("2025-02-01", " Starbucks ", dining, "5", false);
        save("2025-01-15", "Rent", bills, "5", false);
        save("2025-02-01", "   ", bills, "5", false);

        mvc.perform(get("/api/expense/names"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].name").value("Starbucks"))
                .andExpect(jsonPath("$[0].categoryId").value(dining))
                .andExpect(jsonPath("$[1].name").value("Rent"));
    }

    @Test
    void countsACategorysExpenses() throws Exception {
        save("2020-01-01", "Old", dining, "1", false);
        save("2025-01-01", "New", dining, "1", false);
        save("2025-01-01", "Other", bills, "1", false);

        mvc.perform(get("/api/expense/count").param("categoryId", String.valueOf(dining)))
                .andExpect(status().isOk())
                .andExpect(content -> assertThat(content.getResponse().getContentAsString()).isEqualTo("2"));
    }

    @Test
    void createsAnExpenseAsNewEvenWhenSentWithAnId() throws Exception {
        send(post("/api/expense"), "{\"id\": 999999, \"date\": \"2025-05-05\", \"name\": \" Lunch \", \"categoryId\": " + dining + ", \"amount\": \"12.50\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Lunch"));
        assertThat(expenseRepository.count()).isEqualTo(1);
    }

    @Test
    void refusesAnExpenseWithoutADateNameAmountOrKnownCategory() throws Exception {
        send(post("/api/expense"), "{\"date\": \"2025-05-05\", \"name\": \"  \", \"categoryId\": " + dining + ", \"amount\": 1}")
                .andExpect(status().isBadRequest());
        send(post("/api/expense"), "{\"date\": \"2025-05-05\", \"name\": \"Lunch\", \"categoryId\": " + dining + "}")
                .andExpect(status().isBadRequest());
        send(post("/api/expense"), "{\"name\": \"Lunch\", \"categoryId\": " + dining + ", \"amount\": 1}")
                .andExpect(status().isBadRequest());
        send(post("/api/expense"), "{\"date\": \"2025-05-05\", \"name\": \"Lunch\", \"categoryId\": 424242, \"amount\": 1}")
                .andExpect(status().isBadRequest());
        send(post("/api/expense"), "{\"date\": \"2025-05-05\", \"name\": \"" + "x".repeat(256) + "\", \"categoryId\": " + dining + ", \"amount\": 1}")
                .andExpect(status().isBadRequest());
        assertThat(expenseRepository.count()).isZero();
    }

    @Test
    void updatesAnExpenseAndRefusesOneThatIsGone() throws Exception {
        Expense saved = save("2025-05-05", "Lunch", dining, "10", false);

        send(put("/api/expense"), "{\"id\": " + saved.getId() + ", \"date\": \"2025-05-06\", \"name\": \"Dinner\", \"categoryId\": " + dining + ", \"amount\": 20, \"personal\": true}")
                .andExpect(status().isOk());
        Expense updated = expenseRepository.findById(saved.getId()).orElseThrow();
        assertThat(updated.getName()).isEqualTo("Dinner");
        assertThat(updated.isPersonal()).isTrue();

        send(put("/api/expense"), "{\"id\": 424242, \"date\": \"2025-05-06\", \"name\": \"Dinner\", \"categoryId\": " + dining + ", \"amount\": 20}")
                .andExpect(status().isNotFound());
        assertThat(expenseRepository.count()).isEqualTo(1);
    }

    @Test
    void deletesAnExpense() throws Exception {
        Expense saved = save("2025-05-05", "Lunch", dining, "10", false);
        send(delete("/api/expense"), String.valueOf(saved.getId())).andExpect(status().isOk());
        assertThat(expenseRepository.count()).isZero();
    }

    @Test
    void importsRowsAddingANamedCategoryOnce() throws Exception {
        send(post("/api/expense/import"), """
                [{"date": "2025-01-01", "name": " Flight ", "amount": 300, "categoryName": "Travel"},
                 {"date": "2025-01-02", "name": "Hotel", "amount": 200, "categoryName": "travel", "personal": true, "note": "  "},
                 {"date": "2025-01-03", "name": "Lunch", "amount": 15, "categoryId": %d, "note": " with Sam "},
                 {"date": "2025-01-04", "name": "Water", "amount": 3, "categoryName": "DINING"}]
                """.formatted(dining))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.imported").value(4));

        Category travel = categoryRepository.findByNameIgnoreCase("travel").orElseThrow();
        assertThat(travel.getName()).isEqualTo("Travel");
        assertThat(travel.getColor()).matches("#[0-9a-f]{6}");
        assertThat(categoryRepository.count()).isEqualTo(3);
        assertThat(expenseRepository.countByCategoryId(travel.getId())).isEqualTo(2);
        assertThat(expenseRepository.countByCategoryId(dining)).isEqualTo(2);
        assertThat(expenseRepository.findAll()).anySatisfy(expense -> {
            assertThat(expense.getName()).isEqualTo("Flight");
            assertThat(expense.getNote()).isNull();
        }).anySatisfy(expense -> {
            assertThat(expense.getName()).isEqualTo("Hotel");
            assertThat(expense.isPersonal()).isTrue();
            assertThat(expense.getNote()).isNull();
        }).anySatisfy(expense -> assertThat(expense.getNote()).isEqualTo("with Sam"));
    }

    @Test
    void importsNothingWhenAnyRowIsBad() throws Exception {
        send(post("/api/expense/import"), """
                [{"date": "2025-01-01", "name": "Flight", "amount": 300, "categoryName": "Travel"},
                 {"date": "2025-01-02", "name": "", "amount": 200, "categoryId": %d}]
                """.formatted(dining))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Row 2: needs a date, a name and an amount."));
        assertThat(expenseRepository.count()).isZero();
        assertThat(categoryRepository.findByNameIgnoreCase("Travel")).isEmpty();

        send(post("/api/expense/import"), "[{\"date\": \"2025-01-01\", \"name\": \"A\", \"amount\": 1, \"categoryId\": 424242}]")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Row 1: category not found."));
        send(post("/api/expense/import"), "[]")
                .andExpect(status().isBadRequest());
    }

    @Test
    void mergesACategoryIntoAnother() throws Exception {
        save("2025-01-01", "Coffee", dining, "5", false);
        save("2025-01-02", "Rent", bills, "500", false);

        send(post("/api/category/merge"), "{\"fromId\": " + dining + ", \"toId\": " + bills + "}")
                .andExpect(status().isOk());
        assertThat(categoryRepository.existsById(dining)).isFalse();
        assertThat(expenseRepository.countByCategoryId(bills)).isEqualTo(2);

        send(post("/api/category/merge"), "{\"fromId\": " + bills + ", \"toId\": " + bills + "}")
                .andExpect(status().isBadRequest());
    }

    @Test
    void refusesACategoryNameThatIsBlankTakenOrBadlyColored() throws Exception {
        send(post("/api/category"), "{\"name\": \" bills \"}").andExpect(status().isBadRequest());
        send(post("/api/category"), "{\"name\": \"  \"}").andExpect(status().isBadRequest());
        send(post("/api/category"), "{\"name\": \"Pets\", \"color\": \"red\"}").andExpect(status().isBadRequest());
        send(post("/api/category"), "{\"name\": \" Pets \", \"color\": \"#ABCDEF\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Pets"))
                .andExpect(jsonPath("$.color").value("#abcdef"));
    }

    @Test
    void savesANoteAndRefusesAMonthOutOfRange() throws Exception {
        send(post("/api/note"), "{\"year\": 2025, \"month\": 11, \"paid\": true, \"text\": \"Holiday gifts\"}")
                .andExpect(status().isOk());
        send(post("/api/note"), "{\"year\": 2025, \"month\": 12, \"paid\": true}")
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/note/all"))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].text").value("Holiday gifts"));
    }
}
