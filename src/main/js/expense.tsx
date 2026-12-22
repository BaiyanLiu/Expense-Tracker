'use strict';

import React, {useRef, useState} from "react";
import EditExpense from "./editExpense";
import {ExpenseType} from "./calendar";
import {useCategoryLookup} from "./categories";
import {amountClass, formatAmount} from "./amount";

function Expense({expense, dayFocus}: {
    expense: ExpenseType;
    // the day's + button, which takes keyboard focus once this expense is deleted from its form
    dayFocus: React.RefObject<HTMLButtonElement | null>;
}) {

    const [isEditing, setIsEditing] = useState<boolean>(false);
    const row = useRef<HTMLButtonElement>(null);
    const category = useCategoryLookup()(expense.categoryId);

    return (
        <div>
            <button
                ref={row}
                type="button"
                className="expense"
                aria-expanded={isEditing}
                title={[expense.name, category.name, expense.personal && "Personal", expense.note].filter(Boolean).join("\n")}
                style={{"--category-color": category.color} as React.CSSProperties}
                onClick={() => setIsEditing(!isEditing)}>
                <span className="name">{expense.name}</span>
                <span className={`amount ${amountClass(expense.amount)}`}>
                    {formatAmount(expense.amount)}
                </span>
            </button>
            {isEditing &&
                <EditExpense
                    expense={expense}
                    closeForm={(hadFocus, isDeleted) => {
                        setIsEditing(false);
                        hadFocus && (isDeleted ? dayFocus : row).current?.focus({preventScroll: true});
                    }}/>}
        </div>
    )
}

export default React.memo(Expense);