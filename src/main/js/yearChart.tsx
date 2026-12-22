'use strict';

import React, {useState} from "react";
import {ExpenseType} from "./calendar";
import {CategoryOptions, useCategories} from "./categories";
import {formatAmount} from "./amount";
import {toDate} from "./date";

type ExpensesByMonth = Map<number, Map<number, ExpenseType[]>>;
type View = "monthly" | "running";

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
    "October", "November", "December"];

// this year's bars and line; last year's are the same color, faded. A picked category uses its own color.
// Not red, which means a refund or overspending elsewhere in the app
const DEFAULT_COLOR = "#7c8cff";
const PREVIOUS_OPACITY = 0.45;

const WIDTH = 840;
const HEIGHT = 280;
const PLOT_LEFT = 44;
const PLOT_RIGHT = WIDTH - 8;
const PLOT_TOP = 26;
const PLOT_BOTTOM = HEIGHT - 34;
const PLOT_WIDTH = PLOT_RIGHT - PLOT_LEFT;
const SLOT = PLOT_WIDTH / 12;
const BAR_WIDTH = Math.min(26, SLOT * 0.34);
const BAR_GAP = 3;

const sum = (amounts: number[]): number => amounts.reduce((total, amount) => total + amount, 0);

const formatDollars = (amount: number): string => `$${Math.round(amount).toLocaleString("en-US")}`;

// axis labels: $0, $2.5k, $10k
const formatTick = (amount: number): string =>
    amount >= 1000 ? `$${Number((amount / 1000).toFixed(1))}k` : `$${amount}`;

const getChange = (amount: number, previous: number): number | undefined =>
    previous > 0 ? Math.round((amount - previous) / previous * 100) : undefined;

// spending more than last year is the bad case, so up is red and down is green, each with an arrow
const changeClass = (change: number): string => change > 0 ? "negative-text" : "positive-text";
const formatChange = (change: number): string => change > 0 ? `▲ +${change}%` : `▼ ${change}%`;

// a round step giving at most five gridlines
const getScale = (max: number): {top: number, step: number} => {
    for (const step of [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000]) {
        if (max / step <= 5) {
            return {top: Math.max(step, Math.ceil(max / step) * step), step};
        }
    }
    return {top: max, step: max / 4};
}

const isCounted = (expense: ExpenseType, categoryId?: number): boolean =>
    expense.amount > 0 && (categoryId === undefined || expense.categoryId === categoryId);

// spending only: positive amounts; limited to one category when categoryId is set.
// Days after lastDate (0-based month, date) are left out
const getMonthlySpending = (expenses: ExpensesByMonth | undefined, categoryId?: number,
                            lastDate?: [number, number]): number[] =>
    MONTH_LABELS.map((_, month) => {
        let spending = 0;
        expenses?.get(month)?.forEach((day, date) => {
            if (lastDate && (month > lastDate[0] || (month === lastDate[0] && date > lastDate[1]))) {
                return;
            }
            day.forEach(expense => {
                if (isCounted(expense, categoryId)) {
                    spending += expense.amount;
                }
            });
        });
        return spending;
    });

const getDaysInYear = (year: number): number =>
    Math.round((toDate(year + 1, 0, 1).getTime() - toDate(year, 0, 1).getTime()) / 86_400_000);

const getDayOfYear = (year: number, month: number, date: number): number =>
    Math.round((toDate(year, month, date).getTime() - toDate(year, 0, 1).getTime()) / 86_400_000);

// spending so far by each day of the year
const getRunningTotals = (year: number, expenses: ExpensesByMonth | undefined, categoryId?: number): number[] => {
    const byDay = new Array<number>(getDaysInYear(year)).fill(0);
    expenses?.forEach((month, monthIndex) => month.forEach((day, date) => day.forEach(expense => {
        if (isCounted(expense, categoryId)) {
            byDay[getDayOfYear(year, monthIndex, date)] += expense.amount;
        }
    })));
    let total = 0;
    return byDay.map(amount => total += amount);
}

// a month with no expenses at all, even outside the picked category, wasn't tracked
const isUntracked = (expenses: ExpensesByMonth | undefined, month: number): boolean =>
    !Array.from(expenses?.get(month)?.values() ?? []).some(day => day.length > 0);

// rounded top, square bottom on the baseline
const getBarPath = (x: number, y: number): string => {
    const radius = Math.min(4, PLOT_BOTTOM - y);
    return `M${x},${PLOT_BOTTOM} V${y + radius} Q${x},${y} ${x + radius},${y} ` +
        `H${x + BAR_WIDTH - radius} Q${x + BAR_WIDTH},${y} ${x + BAR_WIDTH},${y + radius} V${PLOT_BOTTOM} Z`;
}

function Gridlines({top, step, toY}: {top: number, step: number, toY: (amount: number) => number}) {
    const ticks = Array.from({length: Math.round(top / step) + 1}, (_, i) => i * step);
    return <>
        {ticks.map(tick =>
            <g key={tick}>
                <line className={tick === 0 ? "baseline" : "gridline"} x1={PLOT_LEFT} x2={PLOT_RIGHT} y1={toY(tick)} y2={toY(tick)}/>
                <text className="tick" x={PLOT_LEFT - 8} y={toY(tick) + 4} textAnchor="end">{formatTick(tick)}</text>
            </g>)}
    </>;
}

function YearChart({year, expenses, previousExpenses, isLoading, onSelectMonth}: {
    year: number,
    expenses?: ExpensesByMonth,
    previousExpenses?: ExpensesByMonth,
    // this year's or last year's expenses haven't arrived yet
    isLoading: boolean,
    onSelectMonth: (month: number) => void
}) {

    const categories = useCategories();
    const [categoryId, setCategoryId] = useState<number | undefined>(undefined);
    const [view, setView] = useState<View>("monthly");
    // the month, or day of the year in the running total, under the pointer
    const [hovered, setHovered] = useState<number | undefined>(undefined);
    // a merged or deleted category falls back to all categories
    const category = categories.find(category => category.id === categoryId);
    const color = category?.color ?? DEFAULT_COLOR;

    const previousYear = year - 1;
    const today = new Date();
    // this year is compared with the same dates of last year, so a part month or year isn't set against a whole one
    const isCurrentYear = year === today.getFullYear();
    const lastDate: [number, number] = isCurrentYear ? [today.getMonth(), today.getDate()] : [11, 31];
    const currentMonth = isCurrentYear ? today.getMonth() : undefined;

    const spending = getMonthlySpending(expenses, category?.id);
    const previousSpending = getMonthlySpending(previousExpenses, category?.id);
    const previousSameDates = getMonthlySpending(previousExpenses, category?.id, lastDate);
    const hasPrevious = previousExpenses !== undefined && previousExpenses.size > 0;
    const max = Math.max(...spending, ...(hasPrevious ? previousSpending : []));
    const untracked = MONTH_LABELS.map((_, month) => hasPrevious && isUntracked(previousExpenses, month));

    const categorySelect =
        <select value={category?.id ?? ""} onChange={event =>
            setCategoryId(event.target.value === "" ? undefined : Number(event.target.value))}>
            <option value="">All categories</option>
            <CategoryOptions/>
        </select>;
    const viewToggle =
        <span className="view-toggle" role="group" aria-label="Chart view">
            {(["monthly", "running"] as View[]).map(option =>
                <button key={option} aria-pressed={view === option} onClick={() => {
                    setView(option);
                    setHovered(undefined);
                }}>
                    {option === "monthly" ? "Monthly" : "Running total"}
                </button>)}
        </span>;
    const subject = category ? `${category.name} spending` : "Spending";
    const title =
        <div className="panel-title">
            <span>{subject} by month, {year}{hasPrevious && ` vs ${previousYear}`}</span>
            <span className="controls">{hasPrevious && max > 0 && viewToggle}{categorySelect}</span>
        </div>;

    if (isLoading) {
        return (
            <div className="year-chart">
                {title}
                <div className="empty">Loading…</div>
            </div>
        );
    }

    if (max === 0) {
        return (
            <div className="year-chart">
                {title}
                <div className="empty">No {category ? `${category.name} ` : ""}spending in {year}</div>
            </div>
        );
    }

    const total = sum(spending);
    const previousTotal = sum(previousSameDates);
    const totalChange = getChange(total, previousTotal);
    // averages over whole, tracked months, so this month so far doesn't drag this year's down
    const average = (amounts: number[], counted: (month: number) => boolean): number => {
        const months = amounts.filter((amount, month) => counted(month) && amount > 0);
        return months.length > 0 ? sum(months) / months.length : 0;
    }
    const monthlyAverage = average(spending, month => month !== currentMonth);
    const previousAverage = average(previousSpending, month => !untracked[month]);
    const period = isCurrentYear ? `${year}, to ${MONTH_LABELS[lastDate[0]]} ${lastDate[1]}` : `${year}`;

    const summary =
        <div className="summary">
            <div>
                <div className="label">{period}</div>
                <div className="value">{formatDollars(total)}</div>
            </div>
            {hasPrevious && <>
                <div>
                    <div className="label">{previousYear}{isCurrentYear && ", same dates"}</div>
                    <div className="value">{formatDollars(previousTotal)}</div>
                </div>
                <div>
                    <div className="label">Difference</div>
                    <div className="value">
                        {totalChange === undefined ? "–" :
                            <span className={changeClass(totalChange)}>
                                {totalChange > 0 ? "▲" : "▼"} {formatDollars(Math.abs(total - previousTotal))}
                                <small> ({totalChange > 0 ? "+" : ""}{totalChange}%)</small>
                            </span>}
                    </div>
                </div>
            </>}
            <div>
                <div className="label">Monthly average</div>
                <div className="value">
                    {formatDollars(monthlyAverage)}
                    {hasPrevious && <small className="muted"> vs {formatDollars(previousAverage)}</small>}
                </div>
            </div>
        </div>;

    const swatch = (opacity: number, line?: boolean) =>
        <span className={`swatch ${line ? "line" : ""}`} style={{backgroundColor: color, opacity}}/>;
    const legend = !hasPrevious
        ? <div className="legend">No spending in {previousYear} to compare</div>
        : view === "monthly"
            ? <div className="legend">
                <span>{swatch(PREVIOUS_OPACITY)}{previousYear}</span>
                <span>{swatch(1)}{year}</span>
                {currentMonth !== undefined &&
                    <span><span className="swatch striped" style={{color}}/>{MONTH_LABELS[currentMonth]} so far</span>}
                <span><span className="negative-text">▲</span> spent more <span className="positive-text">▼</span> spent less</span>
            </div>
            : <div className="legend">
                <span>{swatch(PREVIOUS_OPACITY, true)}{previousYear}</span>
                <span>{swatch(1, true)}{year}</span>
            </div>;

    const chart = view === "running" && hasPrevious
        ? <RunningTotal year={year} color={color} lastDate={lastDate} hovered={hovered} setHovered={setHovered}
                        current={getRunningTotals(year, expenses, category?.id)}
                        previous={getRunningTotals(previousYear, previousExpenses, category?.id)}/>
        : <MonthlyBars year={year} color={color} hasPrevious={hasPrevious} currentMonth={currentMonth} lastDate={lastDate}
                       spending={spending} previousSpending={previousSpending} previousSameDates={previousSameDates}
                       untracked={untracked} hovered={hovered} setHovered={setHovered} onSelectMonth={onSelectMonth}/>;

    return (
        <div className="year-chart">
            {title}
            {summary}
            {legend}
            {chart}
            <details>
                <summary>Show as a table</summary>
                <table>
                    <thead>
                    <tr><th>Month</th>{hasPrevious && <th>{previousYear}</th>}<th>{year}</th>{hasPrevious && <th>Change</th>}</tr>
                    </thead>
                    <tbody>
                    {MONTH_LABELS.map((label, month) => {
                        const isPart = month === currentMonth;
                        const previous = isPart ? previousSameDates[month] : previousSpending[month];
                        const change = untracked[month] ? undefined : getChange(spending[month], previous);
                        return (
                            <tr key={month}>
                                <td>{label}{isPart && ` (to ${lastDate[1]})`}</td>
                                {hasPrevious && <td>{untracked[month] ? "No data" : formatAmount(previous)}</td>}
                                <td>{formatAmount(spending[month])}</td>
                                {hasPrevious &&
                                    <td className={change === undefined ? "" : changeClass(change)}>
                                        {change === undefined ? "–" : formatChange(change)}
                                    </td>}
                            </tr>
                        );
                    })}
                    </tbody>
                </table>
            </details>
        </div>
    );
}

function MonthlyBars({year, color, hasPrevious, currentMonth, lastDate, spending, previousSpending, previousSameDates,
                         untracked, hovered, setHovered, onSelectMonth}: {
    year: number,
    color: string,
    hasPrevious: boolean,
    currentMonth?: number,
    lastDate: [number, number],
    spending: number[],
    previousSpending: number[],
    previousSameDates: number[],
    untracked: boolean[],
    hovered?: number,
    setHovered: (month?: number) => void,
    onSelectMonth: (month: number) => void
}) {
    const previousYear = year - 1;
    const {top, step} = getScale(Math.max(...spending, ...(hasPrevious ? previousSpending : [])));
    const toY = (amount: number): number => PLOT_BOTTOM - amount / top * (PLOT_BOTTOM - PLOT_TOP);
    const center = (month: number): number => PLOT_LEFT + month * SLOT + SLOT / 2;

    const tooltip = (month: number) => {
        const isPart = month === currentMonth;
        const previous = isPart ? previousSameDates[month] : previousSpending[month];
        const change = untracked[month] ? undefined : getChange(spending[month], previous);
        return (
            // kept inside the panel: the first and last months' details open away from the edge
            <div className={`tooltip ${month < 2 ? "start" : month > 9 ? "end" : ""}`} style={{left: `${center(month) / WIDTH * 100}%`}}>
                <b>{MONTH_NAMES[month]}{isPart && ` 1–${lastDate[1]}`}</b>
                <div className="row"><span>{year}</span><span>{formatDollars(spending[month])}</span></div>
                {hasPrevious && <>
                    <div className="row">
                        <span>{previousYear}{isPart && ", same days"}</span>
                        <span>{untracked[month] ? "No data" : formatDollars(previous)}</span>
                    </div>
                    {isPart &&
                        <div className="row"><span>{previousYear}, whole month</span><span>{formatDollars(previousSpending[month])}</span></div>}
                    {change !== undefined &&
                        <div className="row">
                            <span>Change</span>
                            <span className={changeClass(change)}>
                                {formatChange(change)} ({formatDollars(Math.abs(spending[month] - previous))})
                            </span>
                        </div>}
                </>}
                <div className="hint">Click to open {MONTH_NAMES[month]}</div>
            </div>
        );
    }

    return (
        <div className="chart" onMouseLeave={() => setHovered(undefined)}>
            <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img"
                 aria-label={`Monthly spending in ${year}${hasPrevious ? ` compared with ${previousYear}` : ""}`}>
                <defs>
                    <pattern id="year-chart-so-far" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                        <rect width="5" height="5" fill={color} opacity={PREVIOUS_OPACITY}/>
                        <rect width="2.5" height="5" fill={color}/>
                    </pattern>
                </defs>
                <Gridlines top={top} step={step} toY={toY}/>
                {spending.map((amount, month) => {
                    const isPart = month === currentMonth;
                    const previous = isPart ? previousSameDates[month] : previousSpending[month];
                    // without last year's data the bar stays centered
                    const x = hasPrevious ? center(month) + BAR_GAP / 2 : center(month) - BAR_WIDTH / 2;
                    const previousX = center(month) - BAR_GAP / 2 - BAR_WIDTH;
                    const change = hasPrevious && !untracked[month] ? getChange(amount, previous) : undefined;
                    const barsTop = Math.min(toY(amount), hasPrevious ? toY(previousSpending[month]) : PLOT_BOTTOM);
                    return (
                        <g key={month} className={`bar ${hovered === month ? "hovered" : ""}`}
                           tabIndex={0} role="button"
                           aria-label={`${MONTH_NAMES[month]}: ${formatAmount(amount)}${hasPrevious ? `, ${year - 1}: ${formatAmount(previousSpending[month])}` : ""}`}
                           onMouseEnter={() => setHovered(month)} onFocus={() => setHovered(month)} onBlur={() => setHovered(undefined)}
                           onClick={() => onSelectMonth(month)}
                           onKeyDown={e => {
                               if (e.key === "Enter" || e.key === " ") {
                                   e.preventDefault();
                                   onSelectMonth(month);
                               }
                           }}>
                            {/* full-height hit target so short bars are easy to click */}
                            <rect className="hit" x={PLOT_LEFT + month * SLOT} y={PLOT_TOP - 22} width={SLOT} height={PLOT_BOTTOM - PLOT_TOP + 22}/>
                            {hasPrevious && untracked[month] &&
                                <text className="tick" x={previousX + BAR_WIDTH / 2} y={PLOT_BOTTOM - 6}
                                      transform={`rotate(-90 ${previousX + BAR_WIDTH / 2} ${PLOT_BOTTOM - 6})`}>
                                    No data
                                </text>}
                            {hasPrevious && previousSpending[month] > 0 &&
                                <path className="fill" fill={color} opacity={PREVIOUS_OPACITY}
                                      d={getBarPath(previousX, toY(previousSpending[month]))}/>}
                            {/* where last year stood on the same day of this month */}
                            {hasPrevious && isPart && previousSpending[month] > 0 &&
                                <line className="same-day" stroke={color} x1={previousX - 3} x2={previousX + BAR_WIDTH + 1}
                                      y1={toY(previous)} y2={toY(previous)}/>}
                            {amount > 0 &&
                                <path className="fill" fill={isPart ? "url(#year-chart-so-far)" : color} d={getBarPath(x, toY(amount))}/>}
                            {change !== undefined &&
                                <text className={`change ${changeClass(change)}`} x={center(month)} y={barsTop - 8} textAnchor="middle">
                                    {change > 0 ? "▲" : "▼"}{Math.abs(change)}%
                                </text>}
                            <text className="label" x={center(month)} y={PLOT_BOTTOM + 18} textAnchor="middle">
                                {MONTH_LABELS[month]}
                            </text>
                            {isPart &&
                                <text className="tick" x={center(month)} y={PLOT_BOTTOM + 31} textAnchor="middle">
                                    to {lastDate[1]}
                                </text>}
                        </g>
                    );
                })}
            </svg>
            {hovered !== undefined && hovered < 12 && tooltip(hovered)}
        </div>
    );
}

function RunningTotal({year, color, lastDate, current, previous, hovered, setHovered}: {
    year: number,
    color: string,
    lastDate: [number, number],
    current: number[],
    previous: number[],
    hovered?: number,
    setHovered: (day?: number) => void
}) {
    const previousYear = year - 1;
    const lastDay = getDayOfYear(year, lastDate[0], Math.min(lastDate[1], 31));
    const end = Math.min(lastDay, current.length - 1);
    const days = Math.max(current.length, previous.length);
    const {top, step} = getScale(Math.max(current[end], previous[previous.length - 1], 1));
    const toY = (amount: number): number => PLOT_BOTTOM - amount / top * (PLOT_BOTTOM - PLOT_TOP);
    const toX = (day: number): number => PLOT_LEFT + day / (days - 1) * PLOT_WIDTH;
    const getPath = (totals: number[], last: number): string =>
        totals.slice(0, last + 1).map((total, day) => `${day ? "L" : "M"}${toX(day).toFixed(1)},${toY(total).toFixed(1)}`).join("");

    const onPointer = (event: React.PointerEvent<SVGRectElement>) => {
        const bounds = event.currentTarget.ownerSVGElement!.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width * WIDTH;
        setHovered(Math.max(0, Math.min(days - 1, Math.round((x - PLOT_LEFT) / PLOT_WIDTH * (days - 1)))));
    }

    const day = hovered !== undefined && hovered < days ? hovered : undefined;
    const date = day === undefined ? undefined : toDate(year, 0, 1 + day);
    const hasCurrent = day !== undefined && day <= end;
    const previousTotal = day === undefined ? 0 : previous[Math.min(day, previous.length - 1)];
    const difference = hasCurrent ? current[day] - previousTotal : undefined;

    return (
        <div className="chart" onMouseLeave={() => setHovered(undefined)}>
            <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img"
                 aria-label={`Running total of spending through ${year} compared with ${previousYear}`}>
                <Gridlines top={top} step={step} toY={toY}/>
                {MONTH_LABELS.map((label, month) => {
                    const start = getDayOfYear(year, month, 1);
                    const next = month === 11 ? days : getDayOfYear(year, month + 1, 1);
                    return <text key={month} className="label" x={toX((start + next) / 2)} y={PLOT_BOTTOM + 18} textAnchor="middle">{label}</text>;
                })}
                <path className="line" stroke={color} opacity={PREVIOUS_OPACITY + 0.1} d={getPath(previous, previous.length - 1)}/>
                <path className="line current" stroke={color} d={getPath(current, end)}/>
                <circle cx={toX(end)} cy={toY(current[end])} r={4} fill={color}/>
                {day !== undefined && <>
                    <line className="crosshair" x1={toX(day)} x2={toX(day)} y1={PLOT_TOP} y2={PLOT_BOTTOM}/>
                    <circle cx={toX(day)} cy={toY(previousTotal)} r={4} fill={color} opacity={PREVIOUS_OPACITY + 0.1}/>
                    {hasCurrent && <circle cx={toX(day)} cy={toY(current[day])} r={4} fill={color}/>}
                </>}
                <rect className="hit" x={PLOT_LEFT} y={PLOT_TOP} width={PLOT_WIDTH} height={PLOT_BOTTOM - PLOT_TOP}
                      onPointerMove={onPointer} onPointerDown={onPointer}/>
            </svg>
            {day !== undefined && date &&
                <div className={`tooltip beside ${day > days / 2 ? "left" : ""}`} style={{left: `${toX(day) / WIDTH * 100}%`}}>
                    <b>Spent by {MONTH_LABELS[date.getMonth()]} {date.getDate()}</b>
                    <div className="row"><span>{year}</span><span>{hasCurrent ? formatDollars(current[day]) : "–"}</span></div>
                    <div className="row"><span>{previousYear}</span><span>{formatDollars(previousTotal)}</span></div>
                    {difference !== undefined &&
                        <div className="row">
                            <span>{difference > 0 ? "Ahead of" : "Behind"} {previousYear}</span>
                            <span className={difference > 0 ? "negative-text" : "positive-text"}>
                                {difference > 0 ? "▲" : "▼"} {formatDollars(Math.abs(difference))}
                            </span>
                        </div>}
                </div>}
        </div>
    );
}

export default React.memo(YearChart);
