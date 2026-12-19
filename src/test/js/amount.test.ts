import {describe, expect, it} from "vitest";
import {evaluateAmount, formatAmount, halveAmount, plural, roundToCents, sumMonth, sumShared} from "../../main/js/amount";
import {ExpenseType} from "../../main/js/calendar";

const expense = (amount: number, personal = false): ExpenseType =>
    ({id: String(amount), date: "2025-01-01", name: "x", categoryId: 1, amount, personal});

describe("evaluateAmount", () => {
    it("reads plain numbers, up to two decimals", () => {
        expect(evaluateAmount("12")).toBe(12);
        expect(evaluateAmount("-5.25")).toBe(-5.25);
        expect(evaluateAmount(".5")).toBe(0.5);
        expect(evaluateAmount("5.")).toBe(5);
        expect(evaluateAmount("1.234")).toBeUndefined();
    });

    it("works out sums, rounded to the cent", () => {
        expect(evaluateAmount("45.80/2")).toBe(22.9);
        expect(evaluateAmount("12 + 8.50")).toBe(20.5);
        expect(evaluateAmount("(12+8.50)*3")).toBe(61.5);
        expect(evaluateAmount("10/3")).toBe(3.33);
        expect(evaluateAmount("-(2+3)")).toBe(-5);
        expect(evaluateAmount("2-3*2")).toBe(-4);
    });

    it("refuses anything else", () => {
        for (const text of ["", "abc", "1/0", "(1+2", "1+", "1..2", "1+2)"]) {
            expect(evaluateAmount(text), text).toBeUndefined();
        }
    });
});

describe("amounts", () => {
    it("rounds away floating point leftovers", () => {
        expect(roundToCents(0.1 + 0.2)).toBe(0.3);
        expect(sumMonth(new Map([[1, [expense(0.1), expense(0.2)]], [2, [expense(-0.3)]]]))).toBe(0);
    });

    it("leaves personal expenses out of the shared total", () => {
        expect(sumShared(new Map([[1, [expense(10), expense(5, true)]], [2, [expense(2.5)]]]))).toBe(12.5);
        expect(sumShared(undefined)).toBe(0);
    });

    it("halves so the halves never come to less than the whole", () => {
        expect(halveAmount(10.01)).toBe(5.01);
        expect(halveAmount(-10.01)).toBe(-5.01);
        expect(halveAmount(10)).toBe(5);
    });

    it("formats with the minus ahead of the dollar sign", () => {
        expect(formatAmount(-1234.5)).toBe("-$1,234.50");
        expect(formatAmount(0)).toBe("$0.00");
    });

    it("pluralizes", () => {
        expect(plural(1, "row")).toBe("1 row");
        expect(plural(2, "row")).toBe("2 rows");
        expect(plural(0, "row")).toBe("0 rows");
    });
});
