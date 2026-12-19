'use strict';

import React from "react";
import {formatAmount} from "./amount";

function YearHeader({year, total, isActive, setActiveYear}: {
    year: number,
    // from the server's monthly totals, so it's right for years that aren't loaded
    total: number,
    isActive: boolean,
    setActiveYear: (year: number) => void
}) {

    return (
        <h2 className={`year-header ${isActive ? "active" : ""}`} onClick={() => setActiveYear(year)}>
            {year} - {formatAmount(total)}
        </h2>
    );
}

export default React.memo(YearHeader);
