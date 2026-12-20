'use strict';

import React, {useState} from "react";
import Expense from "./expense";
import EditExpense from "./editExpense";
import {ExpenseType} from "./calendar";
import {amountClass, formatAmount, sumAmounts} from "./amount";

function Day({index, year, month, date, expenses, onExpenseDeleted}: {
    // the day's place in the month grid, which staggers its ripple as the month opens
    index: number;
    year: number;
    month: number;
    date: number;
    expenses?: ExpenseType[];
    onExpenseDeleted: (id: string) => void;
}) {

    const [isAddingExpense, setIsAddingExpense] = useState<boolean>(false);

    const total = expenses && sumAmounts(expenses);

    return (
        date
            ? <td className="day" style={{"--index": index} as React.CSSProperties}>
                <div className="header">
                    {date}
                    <div
                        className={`add-expense ${isAddingExpense ? "active" : ""}`}
                        title={isAddingExpense ? "Close" : "Add expense"}
                        onClick={() => setIsAddingExpense(!isAddingExpense)}>
                        {/* drawn rather than an icon font glyph, so the plus sits dead center and turns into an × */}
                        <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
                            <path d="M5 1.5v7M1.5 5h7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
                        </svg>
                    </div>
                    {total !== undefined &&
                        <span className={`total ${amountClass(total)}`}>
                            {formatAmount(total)}
                        </span>}
                </div>

                <div className="body">
                {isAddingExpense &&
                    <EditExpense
                        year={year}
                        month={month}
                        date={date}
                        closeForm={() => setIsAddingExpense(false)}/>}
                {expenses?.map(expense =>
                    <Expense
                        key={expense.id}
                        expense={expense}
                        onDeleted={() => onExpenseDeleted(expense.id)}/>)}
                </div>
            </td>

            : <td className="day-empty"></td>
    )
}

export default React.memo(Day);