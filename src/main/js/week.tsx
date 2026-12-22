'use strict';

import React from "react";
import Day from "./day";
import {ExpenseType} from "./calendar";

const DAYS = Array.from({length: 7}, (_, i) => i);

function Week({weekIndex, year, month, week, expenses}: {
    // the week's row in the month, so its days can ripple in after the ones above
    weekIndex: number;
    year: number;
    month: number;
    week: {[_: number]: number},
    expenses?: Map<number, ExpenseType[]>
}) {

    return (
        <tr>
            {DAYS.map(day => {
                const date = week[day];
                return <Day
                    key={day}
                    index={weekIndex * 7 + day}
                    year={year}
                    month={month}
                    date={date}
                    expenses={expenses?.get(date)}/>
            })}
        </tr>
    );
}

export default React.memo(Week);