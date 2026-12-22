# Expense Tracker

A web app for tracking household expenses, built with Spring Boot and React (TypeScript). Expenses are shown on a calendar by year and month, with each month's total and each person's half of it. Changes show up live in every open browser tab.

![Year and month calendar](docs/screenshots/calendar.png)

## Features

- **Calendar view** by year and month, with daily, monthly and yearly totals, a "Paid" toggle and a note for each month.
- **Add and edit expenses** in the calendar, with a category, a note, and a "Personal" flag that leaves an expense out of the split.

  ![Editing an expense](docs/screenshots/edit-expense.png)

- **By Category** breakdown for any month.

  ![Spending by category](docs/screenshots/by-category.png)

- **Year Chart** comparing spending with the previous year, month by month or as a running total, overall or for one category.

  ![Year chart](docs/screenshots/year-chart.png)

- **Categories** with colors, which you can add, rename and merge.

  ![Categories](docs/screenshots/categories.png)

- **CSV export and import**, with a preview before importing.

  ![CSV import preview](docs/screenshots/csv-import.png)

## Running it

### Docker

```
docker compose up -d --build
```

Then open http://localhost:8080. See [DOCKER.md](DOCKER.md) for backups, moving the app to another machine and everyday commands.

### Locally

Needs Java 17:

```
./mvnw spring-boot:run
```

While working on the frontend, `npm run watch` rebuilds it on save.

### Tests

```
./mvnw test
```

runs the backend tests (`src/test/java`) and the frontend tests (`src/test/js`). `npm test` runs just the frontend ones.

> The app has no login, so keep it on localhost or behind authentication.
