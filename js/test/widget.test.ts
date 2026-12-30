import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { FeedbackOptions, FeedbackWidget } from "../src";

const capturePage = vi.fn();
vi.mock("../src/screenshot", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/screenshot")>()),
  capturePage: (...args: unknown[]) => capturePage(...args),
}));

const { createFeedback } = await import("../src");

interface Call {
  url: string;
  body: Record<string, unknown>;
  headers: Record<string, string>;
}

let calls: Call[];
let puts: { url: string; body: unknown }[];
let ticketStatus: number;
let widget: FeedbackWidget;

class FakeXHR {
  upload: { onprogress?: (event: unknown) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  status = 200;
  private url = "";
  open(_method: string, url: string) {
    this.url = url;
  }
  setRequestHeader() {}
  send(body: unknown) {
    puts.push({ url: this.url, body });
    this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 1 });
    queueMicrotask(() => this.onload?.());
  }
}

function fakeFetch(url: string, init: RequestInit): Promise<Response> {
  const headers = init.headers as Record<string, string>;
  calls.push({ url, body: JSON.parse(String(init.body)), headers });
  if (url === "/echo/uploads")
    return Promise.resolve(
      Response.json({ upload_id: `up-${calls.length}`, method: "PUT", url: `https://s3.test/${calls.length}`, headers: {} }, { status: 201 }),
    );
  if (ticketStatus === 400)
    return Promise.resolve(Response.json({ attachments: ["Upload up-1 is missing."] }, { status: 400 }));
  return Promise.resolve(Response.json({ ref: "B-1085", type: "bug", status: "new" }, { status: 201 }));
}

function shadow(): ShadowRoot {
  return document.querySelector("echo-feedback")!.shadowRoot!;
}

function el<T extends Element>(selector: string): T {
  return shadow().querySelector(selector) as T;
}

async function addScreenshot(): Promise<void> {
  el<HTMLButtonElement>("[data-shot-add]").click();
  await vi.waitFor(() => expect(el<HTMLElement>("[data-shot]").dataset.state).not.toBe("capturing"));
}

async function submit(): Promise<void> {
  el<HTMLFormElement>("form").dispatchEvent(new Event("submit", { cancelable: true }));
  await vi.waitFor(() => expect(el<HTMLButtonElement>("[data-submit]").disabled).toBe(false));
}

function setup(overrides: Partial<FeedbackOptions> = {}): FeedbackOptions {
  const options: FeedbackOptions = {
    endpoints: { uploads: "/echo/uploads", tickets: "/echo/tickets" },
    headers: () => ({ "X-CSRFToken": "csrf-1" }),
    page: () => ({ title: "Rental form", url: "https://app.test/rentals/42" }),
    context: () => ({ app_version: "1.2.3" }),
    onSubmitted: vi.fn(),
    ...overrides,
  };
  widget = createFeedback(options);
  return options;
}

beforeEach(() => {
  calls = [];
  puts = [];
  ticketStatus = 201;
  capturePage.mockReset().mockResolvedValue(new Blob(["png"], { type: "image/png" }));
  vi.stubGlobal("fetch", vi.fn(fakeFetch));
  vi.stubGlobal("XMLHttpRequest", FakeXHR);
  URL.createObjectURL = vi.fn(() => "blob:shot");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  widget.destroy();
  vi.unstubAllGlobals();
});

describe("createFeedback", () => {
  it("opens without capturing the page", async () => {
    setup();
    await widget.open();
    expect(el<HTMLDialogElement>("dialog").open).toBe(true);
    expect(capturePage).not.toHaveBeenCalled();
    expect(el<HTMLElement>("[data-shot]").dataset.state).toBe("idle");
    expect(el<HTMLButtonElement>("[data-shot-add]").hidden).toBe(false);
    expect(el<HTMLElement>("[data-shot-include-row]").hidden).toBe(true);
  });

  it("captures the page without the dialog on demand, then sends screenshot and ticket through the host", async () => {
    const options = setup();
    await widget.open("bug");
    let finish: (blob: Blob) => void = () => {};
    capturePage.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    el<HTMLButtonElement>("[data-shot-add]").click();
    expect(el<HTMLElement>("[data-shot]").dataset.state).toBe("capturing");
    expect(el<HTMLButtonElement>("[data-shot-add]").disabled).toBe(true);
    expect(el("[data-shot-preview]").textContent).toBe("Taking a screenshot...");
    await vi.waitFor(() => expect(capturePage).toHaveBeenCalledWith(document.querySelector("echo-feedback"), {}));
    finish(new Blob(["png"], { type: "image/png" }));
    await vi.waitFor(() => expect(el<HTMLElement>("[data-shot]").dataset.state).toBe("captured"));
    expect(shadow().textContent).not.toContain("Page you are coming from");
    expect(el<HTMLInputElement>("[data-shot-include]").checked).toBe(true);
    expect(el<HTMLButtonElement>("[data-shot-add]").hidden).toBe(true);

    el<HTMLTextAreaElement>("textarea").value = "Save button does nothing";
    await submit();

    expect(calls.map((call) => call.url)).toEqual(["/echo/uploads", "/echo/tickets"]);
    expect(calls[0]!.body).toEqual({ filename: "screenshot.png", content_type: "image/png", size: 3 });
    expect(puts).toHaveLength(1);
    const ticket = calls[1]!;
    expect(ticket.headers["X-CSRFToken"]).toBe("csrf-1");
    expect(ticket.headers["Idempotency-Key"]).toBeTruthy();
    expect(ticket.body).toMatchObject({
      type: "bug",
      body: "Save button does nothing",
      page_title: "Rental form",
      page_url: "https://app.test/rentals/42",
      attachments: ["up-1"],
      context: { app_version: "1.2.3" },
    });
    expect(el<HTMLElement>("[data-sent-view]").hidden).toBe(false);
    expect(el("[data-sent-body] strong").textContent).toBe("B-1085");
    expect(el<HTMLElement>("[data-head]").hidden).toBe(true);
    expect(options.onSubmitted).toHaveBeenCalledWith({ ref: "B-1085", type: "bug", status: "new" });
  });

  it("refuses a blank message", async () => {
    setup();
    await widget.open();
    await submit();
    expect(calls).toEqual([]);
    expect(el<HTMLElement>("[data-error]").hidden).toBe(false);
  });

  it("leaves the screenshot out when unchecked", async () => {
    setup();
    await widget.open();
    await addScreenshot();
    el<HTMLInputElement>("[data-shot-include]").checked = false;
    el<HTMLTextAreaElement>("textarea").value = "Nice";
    await submit();
    expect(calls.map((call) => call.url)).toEqual(["/echo/tickets"]);
    expect(calls[0]!.body.attachments).toEqual([]);
  });

  it("shows the backend error and retries with the same key and fresh uploads", async () => {
    setup();
    await widget.open();
    await addScreenshot();
    el<HTMLTextAreaElement>("textarea").value = "Broken";
    ticketStatus = 400;
    await submit();
    expect(el("[data-error]").textContent).toBe("attachments: Upload up-1 is missing.");
    ticketStatus = 201;
    await submit();
    const tickets = calls.filter((call) => call.url === "/echo/tickets");
    expect(tickets[0]!.headers["Idempotency-Key"]).toBe(tickets[1]!.headers["Idempotency-Key"]);
    expect(calls.filter((call) => call.url === "/echo/uploads")).toHaveLength(2);
  });

  it("still sends when the capture fails, and skips it when turned off", async () => {
    capturePage.mockRejectedValueOnce(new Error("tainted"));
    setup();
    await widget.open();
    await addScreenshot();
    expect(el<HTMLElement>("[data-shot]").dataset.state).toBe("failed");
    expect(el("[data-shot-preview]").textContent).toContain("could not be taken");
    expect(el<HTMLButtonElement>("[data-shot-add]").disabled).toBe(false);
    el<HTMLTextAreaElement>("textarea").value = "Hello";
    await submit();
    expect(calls.map((call) => call.url)).toEqual(["/echo/tickets"]);
    widget.destroy();

    setup({ screenshot: false });
    await widget.open();
    expect(el<HTMLElement>("[data-shot]").hidden).toBe(true);
    expect(capturePage).toHaveBeenCalledTimes(1);
  });

  it("gives up on a capture that takes too long", async () => {
    capturePage.mockReturnValueOnce(new Promise(() => {}));
    setup({ screenshot: { timeout: 20 } });
    await widget.open();
    await addScreenshot();
    expect(el<HTMLElement>("[data-shot]").dataset.state).toBe("failed");
    expect(el<HTMLInputElement>("[data-shot-include]").checked).toBe(false);
  });

  it("does not capture a page with too many elements", async () => {
    setup({ screenshot: { maxElements: 1 } });
    await widget.open();
    await addScreenshot();
    expect(capturePage).not.toHaveBeenCalled();
    expect(el<HTMLElement>("[data-shot]").dataset.state).toBe("failed");
  });

  it("rejects files that are not images or videos", async () => {
    setup();
    await widget.open();
    const input = el<HTMLInputElement>("input[type=file]");
    const pdf = new File(["%PDF"], "invoice.pdf", { type: "application/pdf" });
    Object.defineProperty(input, "files", { value: [pdf], configurable: true });
    input.dispatchEvent(new Event("change"));
    expect(el("[data-error]").textContent).toContain("invoice.pdf");
    expect(el("[data-files]").children).toHaveLength(0);
  });

  it("starts a fresh draft after a successful send, keeps it after a cancel", async () => {
    setup();
    await widget.open();
    el<HTMLTextAreaElement>("textarea").value = "Draft";
    widget.close();
    await widget.open();
    expect(el<HTMLTextAreaElement>("textarea").value).toBe("Draft");
    await addScreenshot();
    await submit();
    widget.close();
    await widget.open();
    expect(el<HTMLTextAreaElement>("textarea").value).toBe("");
    expect(el<HTMLElement>("[data-shot]").dataset.state).toBe("idle");
    expect(el<HTMLElement>("[data-form-view]").hidden).toBe(false);
  });

  it("shows the three ticket tabs and no support tab by default", async () => {
    setup();
    await widget.open();
    const tabs = Array.from(shadow().querySelectorAll<HTMLElement>("[role=tab]"));
    expect(tabs.map((tab) => tab.dataset.type)).toEqual(["feedback", "bug", "request"]);
    expect(el("[data-support-view]")).toBeNull();
  });

  it("hides the ticket tabs left out of types and falls back to the first one", async () => {
    setup({ types: ["request", "feedback"] });
    await widget.open("bug");
    const tabs = Array.from(shadow().querySelectorAll<HTMLElement>("[role=tab]"));
    expect(tabs.map((tab) => tab.dataset.type)).toEqual(["feedback", "request"]);
    expect(tabs[0]!.getAttribute("aria-selected")).toBe("true");
    el<HTMLTextAreaElement>("textarea").value = "Hello";
    await submit();
    expect(calls[0]!.body.type).toBe("feedback");
  });

  it("swaps the form for the support contacts on the support tab, and back", async () => {
    setup({ types: ["feedback", "request"], support: { email: "help@example.com", url: "https://help.example.com/new" } });
    await widget.open();
    const tabs = Array.from(shadow().querySelectorAll<HTMLButtonElement>("[role=tab]"));
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Product feedback", "Feature request", "Contact support"]);
    expect(el<HTMLElement>("[data-support-view]").hidden).toBe(true);

    tabs[2]!.click();
    expect(tabs[2]!.getAttribute("aria-selected")).toBe("true");
    expect(el<HTMLElement>("[data-fields]").hidden).toBe(true);
    expect(el<HTMLElement>("[data-support-view]").hidden).toBe(false);
    expect(el<HTMLAnchorElement>("a[href^=mailto]").href).toBe("mailto:help@example.com");
    const request = el<HTMLAnchorElement>("[data-support-url]");
    expect(request.href).toBe("https://help.example.com/new");
    expect(request.target).toBe("_blank");
    expect(request.rel).toBe("noopener noreferrer");
    expect(el(".or")).not.toBeNull();

    tabs[1]!.click();
    expect(el<HTMLElement>("[data-fields]").hidden).toBe(false);
    expect(el<HTMLElement>("[data-support-view]").hidden).toBe(true);
    expect(el("[data-body-label]").textContent).toBe("What would you like us to build?");
  });

  it("shows only the support contacts it is given", async () => {
    setup({ support: { email: "help@example.com" } });
    await widget.open("support");
    expect(el<HTMLElement>("[data-support-view]").hidden).toBe(false);
    expect(el("a[href^=mailto]")).not.toBeNull();
    expect(el("[data-support-url]")).toBeNull();
    expect(el(".or")).toBeNull();
    widget.destroy();

    setup({ support: { url: "https://help.example.com/new" } });
    await widget.open("support");
    expect(el("[data-support-url]")).not.toBeNull();
    expect(el("[data-copy]")).toBeNull();
    expect(el(".or")).toBeNull();
  });

  it("copies the support email address", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    setup({ support: { email: "help@example.com" } });
    await widget.open("support");
    const copy = el<HTMLButtonElement>("[data-copy]");
    expect(copy.getAttribute("aria-label")).toBe("Copy the email address");
    copy.click();
    expect(writeText).toHaveBeenCalledWith("help@example.com");
    await vi.waitFor(() => expect(el("[data-copied]").textContent).toBe("Copied"));
  });

  it("reads the theme each time it opens, light by default", async () => {
    setup();
    await widget.open();
    expect(document.querySelector<HTMLElement>("echo-feedback")!.dataset.theme).toBe("light");
    widget.destroy();

    let theme: "light" | "dark" = "dark";
    setup({ theme: () => theme });
    await widget.open();
    expect(document.querySelector<HTMLElement>("echo-feedback")!.dataset.theme).toBe("dark");
    widget.close();
    theme = "light";
    await widget.open();
    expect(document.querySelector<HTMLElement>("echo-feedback")!.dataset.theme).toBe("light");
  });

  it("renders the dialog in the requested language, right to left for Arabic", async () => {
    setup({ locale: "fr-FR" });
    await widget.open();
    expect(el<HTMLElement>("#echo-title").textContent).toBe("Envoyer un retour");
    expect(el<HTMLButtonElement>("[data-submit]").textContent).toBe("Envoyer");
    expect(el<HTMLDialogElement>("dialog").lang).toBe("fr");
    expect(el<HTMLDialogElement>("dialog").dir).toBe("ltr");
    widget.destroy();

    setup({ locale: "ar" });
    expect(el<HTMLDialogElement>("dialog").dir).toBe("rtl");
  });
});
