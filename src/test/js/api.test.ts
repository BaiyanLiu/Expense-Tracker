import {afterEach, beforeEach, expect, test, vi} from "vitest";
import {send} from "../../main/js/api";

const alert = vi.fn();
const fetchMock = vi.fn();

beforeEach(() => {
    vi.stubGlobal("window", {alert});
    vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
});

test("sends the change as JSON and reports it saved", async () => {
    fetchMock.mockResolvedValue(new Response("{}"));
    expect(await send("PUT", "api/note", {paid: true}, "save the note")).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith("api/note", expect.objectContaining({method: "PUT", body: '{"paid":true}'}));
    expect(alert).not.toHaveBeenCalled();
});

test("shows the server's reason when it gives one", async () => {
    fetchMock.mockResolvedValue(new Response('{"message":"Row 2: category not found."}', {status: 400}));
    expect(await send("POST", "api/expense/import", [], "import the file")).toBe(false);
    expect(alert).toHaveBeenCalledWith("Couldn't import the file. Row 2: category not found.");
});

test("asks to try again when there's no reason", async () => {
    fetchMock.mockResolvedValue(new Response("oops", {status: 500}));
    expect(await send("PUT", "api/note", {}, "save the note")).toBe(false);
    expect(alert).toHaveBeenCalledWith("Couldn't save the note. Please try again.");
});

test("says so when the server can't be reached", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    expect(await send("DELETE", "api/expense", "1", "delete the expense")).toBe(false);
    expect(alert).toHaveBeenCalledWith("Couldn't delete the expense because the server can't be reached. Please try again.");
});
