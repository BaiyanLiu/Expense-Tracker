import {describe, expect, it} from "vitest";
import {toCsv} from "../../main/js/csv";
import {findDuplicates, readExport} from "../../main/js/csvImport";
import {ExpenseType} from "../../main/js/calendar";
import {CategoryType} from "../../main/js/categories";

const categories: CategoryType[] = [{id: 1, name: "Bills", color: "#5b8def"}, {id: 2, name: "Dining, out", color: "#e8a33d"}];

const expenses: ExpenseType[] = [
    {id: "1", date: "2025-01-01", name: "Rent", categoryId: 1, amount: 1850, note: null},
    {id: "2", date: "2025-01-02", name: "Pizza \"Pizza\"", categoryId: 2, amount: 12.5, note: "line one\nline two", personal: true},
    {id: "3", date: "2025-01-03", name: "=SUM(A1)", categoryId: 1, amount: -3, note: "'+quoted"},
    {id: "4", date: "2025-01-04", name: "Gone", categoryId: 99, amount: 1},
];

describe("export and import", () => {
    it("reads back what the export writes", () => {
        const rows = readExport("\ufeff" + toCsv(expenses, categories));
        expect(rows).not.toBeTypeOf("string");
        if (typeof rows === "string") return;
        expect(rows.map(row => row.error)).toEqual([undefined, undefined, undefined, undefined]);
        expect(rows.map(row => [row.line, row.date, row.name, row.categoryName, row.amount, row.note, row.personal])).toEqual([
            [2, "2025-01-01", "Rent", "Bills", 1850, "", false],
            [3, "2025-01-02", "Pizza \"Pizza\"", "Dining, out", 12.5, "line one\nline two", true],
            [4, "2025-01-03", "=SUM(A1)", "Bills", -3, "'+quoted", false],
            [5, "2025-01-04", "Gone", "Unknown", 1, "", false],
        ]);
    });

    it("keeps text Excel would run as a formula as text", () => {
        expect(toCsv([expenses[2]], categories)).toContain(",'=SUM(A1),");
    });

    it("refuses a file that isn't an export", () => {
        expect(readExport("a,b,c\n1,2,3")).toBeTypeOf("string");
        expect(readExport("")).toBeTypeOf("string");
    });

    it("still reads files from before the Type column", () => {
        const rows = readExport("Date,Name,Category,Amount,Note\r\n2025-01-01,Rent,Bills,10,\r\n");
        expect(rows).toHaveLength(1);
    });

    it("says why a row can't be read", () => {
        const rows = readExport("Date,Name,Category,Amount,Note,Type\n2025-02-30,A,B,1,,\n2025-01-01,A,B,abc,,\n2025-01-01,,B,1,,\n2025-01-01,A,B,1,,Work\n");
        expect(typeof rows !== "string" && rows.map(row => row.error)).toEqual(
            ["Can't read the date", "Can't read the amount", "No name", "Can't read the type"]);
    });
});

describe("findDuplicates", () => {
    it("matches each saved expense to one row by date, name and amount", () => {
        const rows = readExport("Date,Name,Category,Amount,Note,Type\n" +
            "2025-01-01,Coffee,Dining,4.5,,\n" +
            "2025-01-01,coffee ,Dining,4.50,,\n" +
            "2025-01-01,Coffee,Dining,5,,\n" +
            "2025-01-02,Coffee,Dining,4.5,,\n");
        if (typeof rows === "string") throw new Error(rows);
        const saved: ExpenseType[] = [{id: "1", date: "2025-01-01", name: "Coffee", categoryId: 2, amount: 4.5}];
        expect([...findDuplicates(rows, saved)]).toEqual([2]);
        expect(findDuplicates(rows, []).size).toBe(0);
    });
});
