'use strict';

import React, {useCallback, useEffect, useMemo, useRef, useState} from "react";
import Year, {OpenMonthRequest} from "./year";
import YearHeader from "./yearHeader";
import YearChart from "./yearChart";
import ImportCsv from "./importCsv";
import Categories, {CategoriesContext, CategoryType} from "./categories";
import {PastNamesContext, PastNameType} from "./editExpense";
import {parseDate, toDateString} from "./date";
import {fetchExpenses, fetchJson} from "./api";
import {useLiveUpdates} from "./liveUpdates";
import {getCarriedCredits, getYearTotal, groupTotalsByMonth, MonthTotalType} from "./totals";
import {downloadCsv} from "./csv";
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome'
import {faChartColumn, faFileArrowDown, faFileArrowUp, faTags} from '@fortawesome/free-solid-svg-icons'

const MIN_YEAR = 1;
const MAX_YEAR = 9999;

// the server's totals and suggested names are fetched again this long after the last change, so a burst of changes
// fetches them once
const REFRESH_DELAY_MS = 300;

const getYear = (expense: ExpenseType): number => parseDate(expense.date)[0];

// a year's expenses, January 1 to December 31
const fetchYear = (year: number): Promise<ExpenseType[]> =>
    fetchExpenses(toDateString(year, 0, 1), toDateString(year, 11, 31));

// keeps the previous object for every item that didn't change, so a reload doesn't reset a box being typed in
const keepSame = <T,>(loaded: T[], previous: T[]): T[] => {
    const previousByContent = new Map(previous.map(item => [JSON.stringify(item), item]));
    return loaded.map(item => previousByContent.get(JSON.stringify(item)) ?? item);
}

function Calendar() {
    const [expenses, setExpenses] = useState<ExpenseType[]>([]);
    const [activeYear, setActiveYear] = useState<number>(new Date().getFullYear());
    const [notes, setNotes] = useState<NoteType[]>([]);
    const [scrollTarget, setScrollTarget] = useState<string | undefined>(undefined);
    const [openMonth, setOpenMonth] = useState<OpenMonthRequest | undefined>(undefined);
    const [showYearChart, setShowYearChart] = useState<boolean>(false);
    const [categories, setCategories] = useState<CategoryType[]>([]);
    const [showCategories, setShowCategories] = useState<boolean>(false);
    const [showImport, setShowImport] = useState<boolean>(false);

    // only the years being looked at are loaded: the year shown and the one before it, which the year chart
    // compares with. Totals for every month come from the server, for the year headers and carried credits
    const [monthTotals, setMonthTotals] = useState<MonthTotalType[]>([]);
    // until the totals first arrive the year headers show a placeholder, not $0.00
    const [totalsLoaded, setTotalsLoaded] = useState<boolean>(false);
    const [pastNames, setPastNames] = useState<PastNameType[]>([]);
    // goes up with every change to an expense, so the import preview can check its file again
    const [expenseChanges, setExpenseChanges] = useState<number>(0);
    // years whose expenses have arrived at least once; until then their months show a placeholder rather than $0.00
    const [loadedYears, setLoadedYears] = useState<Set<number>>(new Set());
    // years loaded or on their way
    const requestedYears = useRef<Set<number>>(new Set());
    // for each year on its way, the changes that arrived since it was asked for (null for a delete), by expense id,
    // so a reply that left them out doesn't undo them
    const pendingChanges = useRef<Map<number, Map<string, ExpenseType | null>>>(new Map());

    const getShownYears = (): number[] => [activeYear, activeYear - 1].filter(year => year >= MIN_YEAR);

    const loadYear = (year: number): void => {
        requestedYears.current.add(year);
        const changes = new Map<string, ExpenseType | null>();
        pendingChanges.current.set(year, changes);
        fetchYear(year).then(loaded => {
            // a newer request for the same year has taken over
            if (pendingChanges.current.get(year) !== changes) {
                return;
            }
            pendingChanges.current.delete(year);
            const yearExpenses = loaded.filter(expense => !changes.has(expense.id));
            changes.forEach(change => {
                if (change && getYear(change) === year) {
                    yearExpenses.push(change);
                }
            });
            setExpenses(prevExpenses => [...prevExpenses.filter(expense => getYear(expense) !== year), ...yearExpenses]);
            setLoadedYears(prev => prev.has(year) ? prev : new Set(prev).add(year));
        }, error => {
            // asked for again the next time the year is shown
            if (pendingChanges.current.get(year) === changes) {
                pendingChanges.current.delete(year);
                requestedYears.current.delete(year);
            }
            console.error(error);
        });
    }

    const loadTotals = (): void => {
        fetchJson<MonthTotalType[]>("api/expense/totals").then(totals => {
            setMonthTotals(totals);
            setTotalsLoaded(true);
        }, console.error);
    }

    const loadPastNames = (): void => {
        fetchJson<PastNameType[]>("api/expense/names").then(setPastNames, console.error);
    }

    const loadNotes = (): void => {
        fetchJson<NoteType[]>("api/note/all").then(loaded => setNotes(prev => keepSame(loaded, prev)), console.error);
    }

    const loadCategories = (): void => {
        fetchJson<CategoryType[]>("api/category/all")
            .then(loaded => setCategories(prev => keepSame(loaded, prev)), console.error);
    }

    const refreshTimeout = useRef<number | undefined>(undefined);
    const scheduleRefresh = (): void => {
        setExpenseChanges(prev => prev + 1);
        window.clearTimeout(refreshTimeout.current);
        refreshTimeout.current = window.setTimeout(() => {
            loadTotals();
            loadPastNames();
        }, REFRESH_DELAY_MS);
    }

    useEffect(() => {
        loadTotals();
        loadPastNames();
        loadNotes();
        loadCategories();

        return () => window.clearTimeout(refreshTimeout.current);
    }, [])

    useEffect(() => {
        getShownYears().filter(year => !requestedYears.current.has(year)).forEach(loadYear);
    }, [activeYear])

    // scroll once the selected year has rendered its months
    useEffect(() => {
        if (scrollTarget) {
            document.getElementById(scrollTarget)?.scrollIntoView({behavior: "smooth"});
            setScrollTarget(undefined);
        }
    }, [scrollTarget, activeYear])

    // works from the latest state, so messages arriving close together don't overwrite each other.
    // An expense in a year that isn't loaded only changes the totals
    const onExpenseMessage = (newExpense: ExpenseType): void => {
        const year = getYear(newExpense);
        pendingChanges.current.forEach(changes => changes.set(newExpense.id, newExpense));
        if (requestedYears.current.has(year)) {
            setExpenses(prevExpenses => {
                const newExpenses = [...prevExpenses];
                const index = newExpenses.findIndex(expense => expense.id === newExpense.id);
                if (index > -1) {
                    newExpenses[index] = newExpense;
                } else {
                    newExpenses.push(newExpense);
                }
                return newExpenses;
            });
        }
        scheduleRefresh();
    }

    const onExpenseDeleted = (id: string): void => {
        pendingChanges.current.forEach(changes => changes.set(id, null));
        setExpenses(prevExpenses => prevExpenses.filter(expense => expense.id !== id));
        scheduleRefresh();
    }

    // an import can add thousands of expenses, too many to send one by one, so the loaded years are loaded again
    const onExpensesImported = (): void => {
        requestedYears.current.forEach(loadYear);
        scheduleRefresh();
    }

    const onNoteMessage = (newNote: NoteType): void => {
        setNotes(prevNotes => {
            const newNotes = [...prevNotes];
            const index = newNotes.findIndex(note => note.year === newNote.year && note.month === newNote.month);
            if (index > -1) {
                newNotes[index] = newNote;
            } else {
                newNotes.push(newNote);
            }
            return newNotes;
        });
    }

    const getNotesByMonth = (): Map<number, Map<number, NoteType>> => {
        const notesByMonth = new Map();

        notes.forEach(note => {
            const year = note.year;
            if (!notesByMonth.has(year)) {
                notesByMonth.set(year, new Map());
            }
            notesByMonth.get(year).set(note.month, note);
        });

        return notesByMonth;
    }

    const onCategoryMessage = (newCategory: CategoryType): void => {
        setCategories(prevCategories => [
            ...prevCategories.filter(category => category.id !== newCategory.id),
            newCategory,
        ]);
    }

    // mirrors the server: everything in the merged category moves over
    const onCategoryMerged = (fromId: number, toId: number): void => {
        setCategories(prevCategories => prevCategories.filter(category => category.id !== fromId));
        setExpenses(prevExpenses => prevExpenses.map(expense =>
            expense.categoryId === fromId ? {...expense, categoryId: toId} : expense));
        // a year on its way may have been read before the merge
        Array.from(pendingChanges.current.keys()).forEach(loadYear);
        setPastNames(prevNames => prevNames.map(pastName =>
            pastName.categoryId === fromId ? {...pastName, categoryId: toId} : pastName));
    }

    // expands the month if it's collapsed, then scrolls to it
    const showMonth = (year: number, month: number): void => {
        setOpenMonth(prev => ({year, month, seq: (prev?.seq ?? 0) + 1}));
        setScrollTarget(`month-${year}-${month}`);
    }

    // every expense, oldest first, fetched when asked for since only a year or two are loaded
    const onExport = (): void => {
        fetchJson<ExpenseType[]>("api/expense/all")
            .then(loaded => {
                const allExpenses = loaded.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
                const today = new Date();
                downloadCsv(`expenses-${toDateString(today.getFullYear(), today.getMonth(), today.getDate())}.csv`,
                    allExpenses, sortedCategories);
            })
            .catch(error => {
                console.error(error);
                window.alert("Couldn't export the expenses. Please try again.");
            });
    }

    const onSelectChartMonth = useCallback((month: number): void => {
        showMonth(activeYear, month);
    }, [activeYear]);

    // the years being looked at are asked for even if loading them failed while the server was away
    const onReconnect = (): void => {
        new Set([...requestedYears.current, ...getShownYears()]).forEach(loadYear);
        scheduleRefresh();
        loadNotes();
        loadCategories();
    }

    useLiveUpdates({
        "/topic/expense": payload => onExpenseMessage(payload.expense),
        "/topic/expense/deleted": payload => onExpenseDeleted(payload.id),
        "/topic/expense/imported": () => onExpensesImported(),
        "/topic/note": payload => onNoteMessage(payload.note),
        "/topic/category": payload => onCategoryMessage(payload.category),
        "/topic/category/merged": payload => onCategoryMerged(payload.fromId, payload.toId),
    }, onReconnect);

    // regrouped only when expenses change, keeping whatever didn't change so only the affected days re-render
    const previousExpensesByDate = useRef<ExpensesByDate | undefined>(undefined);
    const expensesByDate = useMemo(() => {
        previousExpensesByDate.current = groupExpensesByDate(expenses, previousExpensesByDate.current);
        return previousExpensesByDate.current;
    }, [expenses]);
    const notesByMonth = useMemo(getNotesByMonth, [notes]);
    const totalsByMonth = useMemo(() => groupTotalsByMonth(monthTotals), [monthTotals]);
    const credits = useMemo(() => getCarriedCredits(totalsByMonth, activeYear), [totalsByMonth, activeYear]);
    // always offer the current year and the year being viewed, even when they have no expenses
    const years = Array.from(new Set([...totalsByMonth.keys(), new Date().getFullYear(), activeYear]));
    years.sort((a, b) => a - b);
    const isYearLoaded = (year: number): boolean => year < MIN_YEAR || loadedYears.has(year);
    const sortedCategories = useMemo(() => [...categories].sort((a, b) => a.name.localeCompare(b.name)), [categories]);

    return (
        <CategoriesContext.Provider value={sortedCategories}>
        <PastNamesContext.Provider value={pastNames}>
        <div>
            <button className="year-nav" title="Previous year" disabled={activeYear <= MIN_YEAR} onClick={() => setActiveYear(activeYear - 1)}>&lsaquo;</button>
            {years.map(year =>
                <YearHeader
                    key={year}
                    year={year}
                    total={getYearTotal(totalsByMonth.get(year))}
                    isLoading={!totalsLoaded}
                    isActive={year === activeYear}
                    setActiveYear={setActiveYear}/>)}
            <button className="year-nav" title="Next year" disabled={activeYear >= MAX_YEAR} onClick={() => setActiveYear(activeYear + 1)}>&rsaquo;</button>
            <button type="button" className={`panel-button ${showYearChart ? "active" : ""}`} aria-pressed={showYearChart} onClick={() => setShowYearChart(!showYearChart)}>
                <FontAwesomeIcon icon={faChartColumn} size="sm"/>Year Chart
            </button>
            <button type="button" className={`panel-button ${showCategories ? "active" : ""}`} aria-pressed={showCategories} onClick={() => setShowCategories(!showCategories)}>
                <FontAwesomeIcon icon={faTags} size="sm"/>Categories
            </button>
            <button type="button" className="panel-button" title="Download every expense as a CSV file" onClick={onExport}>
                <FontAwesomeIcon icon={faFileArrowDown} size="sm"/>Export CSV
            </button>
            <button type="button" className={`panel-button ${showImport ? "active" : ""}`} aria-pressed={showImport} title="Add expenses from a file made by Export CSV" onClick={() => setShowImport(!showImport)}>
                <FontAwesomeIcon icon={faFileArrowUp} size="sm"/>Import CSV
            </button>
            {showImport && <ImportCsv expenseChanges={expenseChanges}/>}
            {showCategories && <Categories/>}
            {showYearChart &&
                <YearChart
                    year={activeYear}
                    expenses={expensesByDate.get(activeYear)}
                    previousExpenses={expensesByDate.get(activeYear - 1)}
                    isLoading={!isYearLoaded(activeYear) || !isYearLoaded(activeYear - 1)}
                    onSelectMonth={onSelectChartMonth}/>}
            <Year
                year={activeYear}
                expenses={expensesByDate.get(activeYear)}
                notes={notesByMonth.get(activeYear)}
                credits={credits}
                isLoading={!isYearLoaded(activeYear)}
                openMonth={openMonth}/>
        </div>
        </PastNamesContext.Provider>
        </CategoriesContext.Provider>
    );
}

type ExpensesByDate = Map<number, Map<number, Map<number, ExpenseType[]>>>;

const isSameArray = <T,>(a: T[], b: T[]): boolean => a.length === b.length && a.every((item, i) => item === b[i]);

// puts back the previous value for every key whose contents didn't change, and the previous map itself if nothing did
const keepUnchanged = <K, V>(next: Map<K, V>, previous: Map<K, V> | undefined, keep: (next: V, previous: V) => V): Map<K, V> => {
    if (!previous) {
        return next;
    }
    let isSame = next.size === previous.size;
    next.forEach((value, key) => {
        const previousValue = previous.get(key);
        const kept = previousValue === undefined ? value : keep(value, previousValue);
        next.set(key, kept);
        isSame = isSame && kept === previousValue;
    });
    return isSame ? previous : next;
}

const groupExpensesByDate = (expenses: ExpenseType[], previous?: ExpensesByDate): ExpensesByDate => {
    const expensesByDate: ExpensesByDate = new Map();

    expenses.forEach(expense => {
        const [year, monthNumber, date] = parseDate(expense.date);
        const month = monthNumber - 1;

        if (!expensesByDate.has(year)) {
            expensesByDate.set(year, new Map());
        }
        const expensesForYear = expensesByDate.get(year)!;

        if (!expensesForYear.has(month)) {
            expensesForYear.set(month, new Map());
        }
        const expensesForMonth = expensesForYear.get(month)!;

        if (!expensesForMonth.has(date)) {
            expensesForMonth.set(date, []);
        }

        expensesForMonth.get(date)!.push(expense);
    });

    return keepUnchanged(expensesByDate, previous, (year, previousYear) =>
        keepUnchanged(year, previousYear, (month, previousMonth) =>
            keepUnchanged(month, previousMonth, (date, previousDate) =>
                isSameArray(date, previousDate) ? previousDate : date)));
}

export type ExpenseType = {
    id: string,
    date: string,
    name: string,
    categoryId: number,
    amount: number,
    note?: string | null,
    // left out of the month's split
    personal?: boolean,
}

export type NoteType = {
    year: number,
    month: number,
    paid: boolean,
    text: string,
}

export default Calendar;