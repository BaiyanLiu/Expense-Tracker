'use strict';

import React, {useRef, useState} from "react";
import Expense from "./expense";
import EditExpense from "./editExpense";
import {ExpenseType} from "./calendar";
import {amountClass, formatAmount, sumAmounts} from "./amount";

function Day({index, year, month, date, expenses}: {
    // the day's place in the month grid, which staggers its ripple as the month opens
    index: number;
    year: number;
    month: number;
    date: number;
    expenses?: ExpenseType[];
}) {

    const [isAddingExpense, setIsAddingExpense] = useState<boolean>(false);
    // where keyboard focus goes back to when the new expense form, or a deleted expense's form, closes
    const addButton = useRef<HTMLButtonElement>(null);

    const total = expenses && sumAmounts(expenses);
    const today = new Date();
    const isToday = date !== undefined && year === today.getFullYear() && month === today.getMonth() && date === today.getDate();

    return (
        date
            ? <td className={`day ${isToday ? "today" : ""}`} aria-current={isToday ? "date" : undefined}
                  style={{"--index": index} as React.CSSProperties}>
                <div className="header">
                    {isToday
                        ? <><span className="date">{date}</span><span className="today-label">Today</span></>
                        : date}
                    <button
                        ref={addButton}
                        type="button"
                        className={`add-expense ${isAddingExpense ? "active" : ""}`}
                        title={isAddingExpense ? "Close" : "Add expense"}
                        aria-label={isAddingExpense ? "Close" : "Add expense"}
                        aria-expanded={isAddingExpense}
                        onClick={() => setIsAddingExpense(!isAddingExpense)}>
                        {/* drawn rather than an icon font glyph, so the plus sits dead center and turns into an × */}
                        <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
                            <path d="M5 1.5v7M1.5 5h7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
                        </svg>
                    </button>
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
                        closeForm={hadFocus => {
                            setIsAddingExpense(false);
                            hadFocus && addButton.current?.focus({preventScroll: true});
                        }}/>}
                {expenses?.map(expense =>
                    <Expense key={expense.id} expense={expense} dayFocus={addButton}/>)}
                </div>
            </td>

            : <td className="day-empty"></td>
    )
}

export default React.memo(Day);