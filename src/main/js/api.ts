import {ExpenseType} from "./calendar";

export const fetchJson = <T,>(url: string): Promise<T> =>
    fetch(url).then(response => {
        if (!response.ok) {
            throw new Error(`${url} answered ${response.status}`);
        }
        return response.json();
    });

// the expenses between two dates, both included
export const fetchExpenses = (from: string, to: string): Promise<ExpenseType[]> =>
    fetchJson(`api/expense?from=${from}&to=${to}`);

// sends a change to the server and returns whether it was saved. If it wasn't, the user has been told;
// action finishes the sentence "Couldn't ...", e.g. "save the expense"
export const send = async (method: "POST" | "PUT" | "DELETE", url: string, body: unknown, action: string): Promise<boolean> => {
    let response: Response;
    try {
        response = await fetch(url, {
            method,
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(body),
        });
    } catch {
        window.alert(`Couldn't ${action} because the server can't be reached. Please try again.`);
        return false;
    }
    if (!response.ok) {
        // some refusals come with a reason, e.g. which row of an import was wrong
        const reason = await response.json().then(error => error.message, () => undefined);
        window.alert(`Couldn't ${action}. ${reason ?? "Please try again."}`);
    }
    return response.ok;
}
