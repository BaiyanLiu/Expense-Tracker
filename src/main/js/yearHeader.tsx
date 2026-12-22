'use strict';

import React from "react";
import {formatAmount} from "./amount";

function YearHeader({year, total, isLoading, isActive, setActiveYear}: {
    year: number,
    // from the server's monthly totals, so it's right for years that aren't loaded
    total: number,
    // the totals haven't arrived yet, so the total would read $0.00
    isLoading: boolean,
    isActive: boolean,
    setActiveYear: (year: number) => void
}) {

    return (
        <h2 className={`year-header ${isActive ? "active" : ""}`}>
            {/* the whole heading is the button, so it's reachable with Tab */}
            <button type="button" aria-current={isActive ? "true" : undefined} onClick={() => setActiveYear(year)}>
                {year} -{" "}
                {isLoading
                    ? <span className="loading-amount" role="status" aria-label="Loading"/>
                    : formatAmount(total)}
            </button>
        </h2>
    );
}

export default React.memo(YearHeader);
