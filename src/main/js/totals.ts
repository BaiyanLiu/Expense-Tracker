import {roundToCents} from "./amount";

// what a month's expenses come to, from the server; month is 1-12, and shared leaves out personal expenses
export type MonthTotalType = {
    year: number,
    month: number,
    total: number,
    shared: number,
}

// by year, then month (0-11)
export type TotalsByMonth = Map<number, Map<number, MonthTotalType>>;

export const groupTotalsByMonth = (monthTotals: MonthTotalType[]): TotalsByMonth => {
    const totalsByMonth: TotalsByMonth = new Map();
    monthTotals.forEach(monthTotal => {
        if (!totalsByMonth.has(monthTotal.year)) {
            totalsByMonth.set(monthTotal.year, new Map());
        }
        totalsByMonth.get(monthTotal.year)!.set(monthTotal.month - 1, monthTotal);
    });
    return totalsByMonth;
}

export const getYearTotal = (months?: Map<number, MonthTotalType>): number => {
    let total = 0;
    months?.forEach(month => total += month.total);
    return roundToCents(total);
}

// A month whose shared expenses come to less than zero (more came in than went out) carries that credit into the
// next month's Each, and only there. A credit the next month doesn't use up carries on again, so it's never lost,
// and months with no expenses pass it straight through. Returns the credit carried into each month of the year,
// as a negative amount, for months that have one
export const getCarriedCredits = (totalsByMonth: TotalsByMonth, year: number): Map<number, number> => {
    const credits = new Map<number, number>();
    const firstYear = Math.min(...totalsByMonth.keys());
    if (!Number.isFinite(firstYear) || firstYear > year) {
        return credits;
    }
    let credit = 0;
    for (let y = firstYear; y <= year; y++) {
        for (let month = 0; month < 12; month++) {
            if (y === year && credit < 0) {
                credits.set(month, credit);
            }
            credit = Math.min(0, roundToCents(credit + (totalsByMonth.get(y)?.get(month)?.shared ?? 0)));
        }
    }
    return credits;
}
