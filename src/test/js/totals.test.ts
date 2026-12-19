import {describe, expect, it} from "vitest";
import {getCarriedCredits, getYearTotal, groupTotalsByMonth, MonthTotalType} from "../../main/js/totals";
import {parseDate, toDate, toDateString} from "../../main/js/date";

// month is 1-12, as the server sends it
const total = (year: number, month: number, shared: number, all = shared): MonthTotalType => ({year, month, total: all, shared});

describe("totals", () => {
    it("adds up a year from its months", () => {
        const byMonth = groupTotalsByMonth([total(2025, 1, 0.1), total(2025, 2, 0.2), total(2024, 12, 100)]);
        expect(getYearTotal(byMonth.get(2025))).toBe(0.3);
        expect(getYearTotal(byMonth.get(2023))).toBe(0);
        expect(byMonth.get(2024)!.get(11)!.total).toBe(100);
    });

    it("carries a credit forward until it's used up, across years and empty months", () => {
        const byMonth = groupTotalsByMonth([total(2024, 11, -50), total(2025, 1, 20), total(2025, 3, 100)]);
        // December 2024 has no expenses, so the credit passes straight through to January
        expect(getCarriedCredits(byMonth, 2024)).toEqual(new Map([[11, -50]]));
        expect(getCarriedCredits(byMonth, 2025)).toEqual(new Map([[0, -50], [1, -30], [2, -30]]));
    });

    it("has no credits before the first year or with no totals", () => {
        expect(getCarriedCredits(groupTotalsByMonth([total(2025, 1, -10)]), 2024).size).toBe(0);
        expect(getCarriedCredits(groupTotalsByMonth([]), 2025).size).toBe(0);
    });
});

describe("dates", () => {
    it("reads and writes YYYY-MM-DD without the timezone shifting them", () => {
        expect(parseDate("2025-03-09")).toEqual([2025, 3, 9]);
        expect(toDateString(2025, 2, 9)).toBe("2025-03-09");
        expect(toDateString(5, 0, 1)).toBe("0005-01-01");
    });

    it("keeps years under 100 as they are", () => {
        expect(toDate(50, 0, 1).getFullYear()).toBe(50);
        expect(toDate(2024, 1, 29).getDate()).toBe(29);
    });
});
