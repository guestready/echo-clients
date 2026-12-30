import { HostApi, HostError } from "./api";
import { mergeLabels } from "./labels";
import { type Locale, RTL_LOCALES, resolveLocale } from "./locales";
import { capturePage, pageTooLarge } from "./screenshot";
import { STYLES } from "./styles";
import type { FeedbackOptions, FeedbackWidget, Labels, Page, Ticket, TicketType } from "./types";

type Tab = TicketType | "support";

const TYPES: TicketType[] = ["feedback", "bug", "request"];
const MB = 1024 * 1024;
const MAX_IMAGE_BYTES = 10 * MB;
const MAX_VIDEO_BYTES = 500 * MB;
const CAPTURE_TIMEOUT_MS = 15000;
const ACCEPT = "image/png,image/jpeg,image/gif,image/webp,image/heic,.heic,video/mp4,video/quicktime,video/webm";

interface Attachment {
  file: Blob;
  name: string;
  uploadId?: string;
  row?: HTMLLIElement;
}

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

function defaultPage(): Page {
  const heading = document.querySelector("h1")?.textContent?.trim();
  return { title: heading || document.title, url: location.href };
}

function defaultContext(): Record<string, unknown> {
  return {
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    screen: `${screen.width}x${screen.height}`,
    language: navigator.language,
    user_agent: navigator.userAgent.slice(0, 300),
  };
}

function newKey(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function createFeedback(options: FeedbackOptions): FeedbackWidget {
  const locale = resolveLocale(options.locale);
  const labels: Labels = mergeLabels(options.labels, locale);
  const api = new HostApi(options);
  const maxFiles = options.maxFiles ?? 5;
  const shown = TYPES.filter((value) => options.types?.includes(value) ?? true);
  const types = shown.length ? shown : TYPES;
  const first = types[0]!;

  const host = document.createElement("echo-feedback");
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${STYLES}</style>${template(labels, locale, types, options)}`;
  (options.container ?? document.body).appendChild(host);

  const $ = <T extends Element>(selector: string): T => root.querySelector(selector) as T;
  const dialog = $<HTMLDialogElement>("dialog");
  const form = $<HTMLFormElement>("form");
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-type]"));
  const fields = $<HTMLElement>("[data-fields]");
  const supportView = $<HTMLElement>("[data-support-view]");
  const bodyLabel = $<HTMLLabelElement>("[data-body-label]");
  const body = $<HTMLTextAreaElement>("textarea");
  const shotSection = $<HTMLElement>("[data-shot]");
  const shotPreview = $<HTMLElement>("[data-shot-preview]");
  const shotInclude = $<HTMLInputElement>("[data-shot-include]");
  const shotIncludeRow = $<HTMLLabelElement>("[data-shot-include-row]");
  const shotAdd = $<HTMLButtonElement>("[data-shot-add]");
  const shotRetake = $<HTMLButtonElement>("[data-retake]");
  const fileInput = $<HTMLInputElement>("input[type=file]");
  const drop = $<HTMLLabelElement>("[data-drop]");
  const fileList = $<HTMLUListElement>("[data-files]");
  const error = $<HTMLParagraphElement>("[data-error]");
  const submit = $<HTMLButtonElement>("[data-submit]");
  const formView = $<HTMLElement>("[data-form-view]");
  const sentView = $<HTMLElement>("[data-sent-view]");
  const head = $<HTMLElement>("[data-head]");
  const sentBody = $<HTMLParagraphElement>("[data-sent-body]");

  let type: Tab = first;
  let page: Page = defaultPage();
  let key = newKey();
  let files: Attachment[] = [];
  let shot: Attachment | null = null;
  let shotUrl = "";
  let sending = false;
  let sent = false;
  let capturing = 0;

  function selectType(next: Tab): void {
    type = next;
    for (const tab of tabs) tab.setAttribute("aria-selected", String(tab.dataset.type === next));
    fields.hidden = next === "support";
    if (supportView) supportView.hidden = next !== "support";
    if (next === "support") return;
    bodyLabel.textContent = labels.types[next].label;
    body.placeholder = labels.types[next].placeholder;
  }

  function showError(message: string): void {
    error.textContent = message;
    error.hidden = !message;
  }

  function showShotState(state: "idle" | "capturing" | "captured" | "failed"): void {
    shotSection.dataset.state = state;
    shotAdd.hidden = state === "captured";
    shotAdd.disabled = state === "capturing";
    shotIncludeRow.hidden = state !== "captured";
    shotRetake.hidden = state !== "captured";
  }

  function setShot(blob: Blob | null, failure = ""): void {
    if (shotUrl) URL.revokeObjectURL(shotUrl);
    shotUrl = blob ? URL.createObjectURL(blob) : "";
    shot = blob ? { file: blob, name: blob.type === "image/png" ? "screenshot.png" : "screenshot.jpg" } : null;
    shotPreview.replaceChildren();
    if (blob) {
      const link = document.createElement("a");
      link.href = shotUrl;
      link.target = "_blank";
      link.rel = "noopener";
      link.title = labels.viewScreenshot;
      const image = document.createElement("img");
      image.src = shotUrl;
      image.alt = labels.screenshot;
      link.appendChild(image);
      shotPreview.appendChild(link);
    } else {
      shotPreview.textContent = failure;
    }
    shotInclude.checked = Boolean(blob);
    showShotState(blob ? "captured" : failure ? "failed" : "idle");
  }

  async function takeScreenshot(): Promise<void> {
    if (options.screenshot === false || capturing) return;
    const settings = options.screenshot ?? {};
    const attempt = ++capturing;
    showShotState("capturing");
    const spinner = document.createElement("span");
    spinner.className = "spinner";
    shotPreview.replaceChildren(spinner, labels.capturing);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await nextPaint();
      if (pageTooLarge(settings)) throw new Error("page too large");
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), settings.timeout ?? CAPTURE_TIMEOUT_MS);
      });
      const blob = await Promise.race([capturePage(host, settings), timeout]);
      if (attempt === capturing) setShot(blob);
    } catch {
      if (attempt === capturing) setShot(null, labels.captureFailed);
    } finally {
      clearTimeout(timer);
      if (attempt === capturing) capturing = 0;
    }
  }

  function clearShot(): void {
    capturing = 0;
    setShot(null);
  }

  function renderFiles(): void {
    fileList.replaceChildren(
      ...files.map((item, index) => {
        const row = document.createElement("li");
        const name = document.createElement("span");
        name.className = "name";
        name.textContent = item.name;
        const bar = document.createElement("span");
        bar.className = "bar";
        bar.hidden = !sending;
        bar.appendChild(document.createElement("span"));
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "link";
        remove.textContent = labels.remove;
        remove.disabled = sending;
        remove.addEventListener("click", () => {
          files.splice(index, 1);
          renderFiles();
        });
        row.append(name, bar, remove);
        item.row = row;
        return row;
      }),
    );
  }

  function addFiles(list: FileList | null): void {
    const problems: string[] = [];
    for (const file of Array.from(list ?? [])) {
      const video = file.type.startsWith("video/");
      if (!video && !file.type.startsWith("image/")) problems.push(`${file.name} ${labels.unsupported}`);
      else if (file.size > (video ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES)) problems.push(`${file.name} ${labels.tooLarge}`);
      else if (files.length + (shot && shotInclude.checked ? 1 : 0) >= maxFiles)
        problems.push(labels.tooMany.replace("{max}", String(maxFiles)));
      else files.push({ file, name: file.name });
    }
    fileInput.value = "";
    showError([...new Set(problems)].join(" "));
    renderFiles();
  }

  function setProgress(item: Attachment, ratio: number): void {
    const bar = item.row?.querySelector<HTMLElement>(".bar span");
    if (bar) bar.style.width = `${Math.round(ratio * 100)}%`;
  }

  function setSending(value: boolean): void {
    sending = value;
    submit.disabled = value;
    submit.textContent = value ? labels.sending : labels.submit;
    renderFiles();
  }

  async function send(): Promise<void> {
    if (sending || type === "support") return;
    const text = body.value.trim();
    if (!text) {
      showError(labels.blankBody);
      body.focus();
      return;
    }
    showError("");
    setSending(true);
    const attachments = [...(shot && shotInclude.checked ? [shot] : []), ...files];
    try {
      const uploadIds: string[] = [];
      for (const item of attachments) {
        if (!item.uploadId) {
          const upload = await api.createUpload(item.file, item.name);
          await api.putFile(upload, item.file, (ratio) => setProgress(item, ratio));
          item.uploadId = upload.upload_id;
        }
        uploadIds.push(item.uploadId);
      }
      const ticket: Ticket = await api.createTicket(
        {
          type,
          body: text,
          page_title: page.title.slice(0, 255),
          page_url: page.url,
          attachments: uploadIds,
          context: { ...defaultContext(), ...options.context?.() },
        },
        key,
      );
      sent = true;
      const [before = "", ...after] = labels.sentBody.split("{ref}");
      const ref = document.createElement("strong");
      ref.textContent = ticket.ref;
      sentBody.replaceChildren(before, ref, after.join(ticket.ref));
      head.hidden = true;
      formView.hidden = true;
      sentView.hidden = false;
      options.onSubmitted?.(ticket);
    } catch (failure) {
      if (failure instanceof HostError && failure.status === 400) {
        // A refused upload cannot be claimed again: the next try uploads every file afresh.
        for (const item of attachments) item.uploadId = undefined;
        showError(failure.message);
      } else {
        showError(labels.failed);
      }
    } finally {
      setSending(false);
    }
  }

  function reset(): void {
    form.reset();
    files = [];
    key = newKey();
    sent = false;
    formView.hidden = false;
    sentView.hidden = true;
    head.hidden = false;
    showError("");
    selectType(first);
    renderFiles();
    clearShot();
  }

  for (const tab of tabs) tab.addEventListener("click", () => selectType(tab.dataset.type as Tab));
  const copy = root.querySelector<HTMLButtonElement>("[data-copy]");
  copy?.addEventListener("click", () => {
    navigator.clipboard?.writeText(options.support?.email ?? "").then(() => {
      const status = $<HTMLElement>("[data-copied]");
      status.textContent = labels.copied;
      setTimeout(() => (status.textContent = ""), 2000);
    }, () => {});
  });
  fileInput.addEventListener("change", () => addFiles(fileInput.files));
  drop.addEventListener("dragover", (event) => {
    event.preventDefault();
    drop.classList.add("dragging");
  });
  drop.addEventListener("dragleave", () => drop.classList.remove("dragging"));
  drop.addEventListener("drop", (event) => {
    event.preventDefault();
    drop.classList.remove("dragging");
    addFiles(event.dataTransfer?.files ?? null);
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void send();
  });
  shotAdd.addEventListener("click", () => void takeScreenshot());
  shotRetake.addEventListener("click", () => void takeScreenshot());
  $<HTMLButtonElement>("[data-another]").addEventListener("click", () => {
    reset();
    body.focus();
  });
  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-close]"))
    button.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => sending && event.preventDefault());
  shotSection.hidden = options.screenshot === false;
  clearShot();

  return {
    async open(initial?: TicketType) {
      if (dialog.open) return;
      if (sent) reset();
      if (initial) selectType(tabs.some((tab) => tab.dataset.type === initial) ? initial : first);
      page = options.page?.() ?? defaultPage();
      host.dataset.theme = options.theme?.() ?? "light";
      dialog.showModal();
      if (type === "support") tabs[tabs.length - 1]!.focus();
      else body.focus();
    },
    close() {
      dialog.close();
    },
    destroy() {
      if (shotUrl) URL.revokeObjectURL(shotUrl);
      host.remove();
    },
  };
}

function template(labels: Labels, locale: Locale, types: TicketType[], options: FeedbackOptions): string {
  const tab = (value: Tab, text: string) =>
    `<button type="button" role="tab" class="tab" data-type="${value}" aria-selected="${value === types[0]}">${escape(text)}</button>`;
  const tabs = types.map((value) => tab(value, labels.types[value].tab)).join("");
  const { email, url } = options.support ?? {};
  const emailBlock = email
    ? `<p class="label">${escape(labels.supportEmail)}</p>
      <div class="support-row">
        <a class="button primary" href="mailto:${escape(email)}">${escape(email)}</a>
        <button type="button" class="button square" data-copy aria-label="${escape(labels.copyEmail)}" title="${escape(labels.copyEmail)}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg></button>
        <span class="hint" role="status" data-copied></span>
      </div>`
    : "";
  const urlBlock = url
    ? `<a class="button primary" href="${escape(url)}" target="_blank" rel="noopener noreferrer" data-support-url>${escape(labels.supportRequest)}</a>`
    : "";
  const supportPanel = options.support
    ? `<div class="support" data-support-view hidden>
        <h3>${escape(labels.supportTitle)}</h3>
        <p class="support-text">${escape(labels.supportText)}</p>
        ${emailBlock}${email && url ? `<p class="or">${escape(labels.or)}</p>` : ""}${urlBlock}
      </div>`
    : "";
  return `
<dialog aria-labelledby="echo-title" lang="${locale}" dir="${RTL_LOCALES.has(locale) ? "rtl" : "ltr"}">
  <form novalidate>
    <div class="head" data-head>
      <div>
        <h2 id="echo-title">${escape(labels.title)}</h2>
        <p class="subtitle">${escape(labels.subtitle)}</p>
      </div>
      <button type="button" class="icon-button" data-close aria-label="${escape(labels.close)}">&times;</button>
    </div>
    <div data-form-view>
      <div role="tablist" class="tabs">${tabs}${options.support ? tab("support", labels.supportTab) : ""}</div>
      ${supportPanel}
      <div data-fields>
      <label class="label" for="echo-body" data-body-label>${escape(labels.types[types[0]!].label)}</label>
      <textarea id="echo-body" required placeholder="${escape(labels.types[types[0]!].placeholder)}"></textarea>
      <div class="shot" data-shot>
        <div class="shot-preview" data-shot-preview></div>
        <div class="shot-body">
          <button type="button" class="button small" data-shot-add>${escape(labels.addScreenshot)}</button>
          <label class="check" data-shot-include-row><input type="checkbox" data-shot-include> ${escape(labels.screenshot)}</label>
          <p class="hint">${escape(labels.screenshotHint)}</p>
          <button type="button" class="link" data-retake>${escape(labels.retake)}</button>
        </div>
      </div>
      <p class="label">${escape(labels.files)} <small>${escape(labels.optional)}</small></p>
      <label class="drop" data-drop>
        <input class="sr-only" type="file" multiple accept="${ACCEPT}">
        <strong>${escape(labels.chooseFiles)}</strong>
        <span>${escape(labels.filesHint)}</span>
      </label>
      <ul class="files" data-files></ul>
      <p class="error" role="alert" data-error hidden></p>
      <div class="foot">
        <button type="button" class="button" data-close>${escape(labels.cancel)}</button>
        <button type="submit" class="button primary" data-submit>${escape(labels.submit)}</button>
      </div>
      </div>
    </div>
    <div class="sent" data-sent-view hidden>
      <button type="button" class="icon-button sent-close" data-close aria-label="${escape(labels.close)}">&times;</button>
      <span class="sent-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
      <h2>${escape(labels.sentTitle)}</h2>
      <p data-sent-body></p>
      <div class="sent-actions">
        <button type="button" class="button" data-another>${escape(labels.sendAnother)}</button>
        <button type="button" class="button primary" data-close>${escape(labels.close)}</button>
      </div>
    </div>
  </form>
</dialog>`;
}

function nextPaint(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
}
