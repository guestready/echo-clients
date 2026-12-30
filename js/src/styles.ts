export const STYLES: string = `
:host { all: initial; }
dialog {
  --primary: #4f6bd8; --primary-dark: #3f58bd; --primary-text: #4f6bd8; --focus: rgba(79, 107, 216, 0.2);
  --ink: #1f2430; --muted: #4a5263; --subtle: #5b6475; --faint: #6b7385;
  --surface: #fff; --surface-hover: #f7f8fa; --inset: #f9fafb; --inset-hover: #eef1fb; --track: #eef1f6;
  --line: #e3e7ee; --field: #d5dae3; --dashed: #c9cfda;
  --error-bg: #fce8e6; --error: #b42318; --success-bg: #e3f4ea; --success: #1f8a4c;
  --shadow: rgba(31, 36, 48, 0.25);
  box-sizing: border-box; width: min(510px, calc(100vw - 32px)); max-height: calc(100vh - 32px); overflow: auto;
  margin: auto; padding: 23px 25px 25px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface);
  color: var(--ink); font: 13px/1.45 Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  box-shadow: 0 20px 50px var(--shadow);
}
dialog::backdrop { background: rgba(31, 36, 48, 0.35); }
:host([data-theme="dark"]) dialog {
  color-scheme: dark;
  --primary-text: #8ba9e3; --focus: rgba(100, 136, 230, 0.35);
  --ink: #eceff4; --muted: #a6b0c1; --subtle: #a6b0c1; --faint: #8f9aae;
  --surface: #1c212b; --surface-hover: #2c3341; --inset: #242a36; --inset-hover: #2f3748; --track: #2c3341;
  --line: #3c4454; --field: #4b5568; --dashed: #4b5568;
  --error-bg: #3f2224; --error: #f28b82; --success-bg: #1a3324; --success: #6fcf97;
  --shadow: rgba(0, 0, 0, 0.5);
}
:host([data-theme="dark"]) dialog::backdrop { background: rgba(0, 0, 0, 0.6); }
:host([data-theme="dark"]) textarea::placeholder { color: var(--faint); }
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
button, input, textarea { font: inherit; color: inherit; }
button { cursor: pointer; }
.head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
h2 { margin: 0; font-size: 21px; line-height: 26px; font-weight: 700; letter-spacing: -0.01em; }
.subtitle { margin: 3px 0 0; color: var(--muted); }
.icon-button { flex: none; width: 32px; height: 32px; border: 0; border-radius: 8px; background: transparent; color: var(--muted); font-size: 20px; line-height: 1; }
.icon-button:hover { background: var(--track); color: var(--ink); }
.tabs { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 4px; margin-top: 16px; padding: 3px; border-radius: 8px; background: var(--track); }
.tab { min-height: 32px; padding: 4px 6px; border: 0; border-radius: 6px; background: transparent; color: var(--subtle); font-size: 13px; font-weight: 600; line-height: 1.25; overflow-wrap: break-word; hyphens: auto; }
.tab:hover { color: var(--ink); }
.tab[aria-selected="true"] { background: var(--primary); color: #fff; box-shadow: 0 1px 2px rgba(31, 36, 48, 0.18); }
.label { display: block; margin: 17px 0 3px; font-size: 12.5px; font-weight: 600; }
.label small { font-weight: 400; color: var(--faint); font-size: inherit; }
textarea { display: block; width: 100%; border: 1px solid var(--field); border-radius: 6px; background: var(--surface); padding: 8px 10px; font-size: 13px; }
textarea { height: 116px; resize: vertical; line-height: 19px; }
textarea:focus { outline: none; border-color: var(--primary); box-shadow: 0 0 0 3px var(--focus); }
.shot { margin-top: 17px; display: flex; gap: 12px; align-items: flex-start; }
.shot-preview { flex: none; width: 120px; height: 75px; border: 1px solid var(--line); border-radius: 6px; background: var(--inset) center / cover no-repeat; display: flex; align-items: center; justify-content: center; color: var(--faint); font-size: 11px; text-align: center; padding: 4px; }
.shot-preview a { display: block; width: 100%; height: 100%; }
.shot-preview img { width: 100%; height: 100%; object-fit: cover; object-position: top left; border-radius: 5px; }
.shot-body { min-width: 0; }
.check { display: flex; gap: 8px; align-items: center; font-size: 12.5px; font-weight: 600; }
.check input { width: 15px; height: 15px; accent-color: var(--primary); margin: 0; }
.hint { margin: 2px 0 0; font-size: 11px; color: var(--subtle); }
.link { border: 0; padding: 0; background: none; color: var(--primary-text); font-size: 11.5px; font-weight: 600; }
.link:hover { text-decoration: underline; }
.drop { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 69px; padding: 0 12px; border: 1px dashed var(--dashed); border-radius: 6px; background: var(--inset); text-align: center; cursor: pointer; }
.drop:hover, .drop.dragging { border-color: var(--primary); background: var(--inset-hover); }
.drop strong { color: var(--primary-text); font-size: 13px; }
.drop span { margin-top: 2px; color: var(--muted); font-size: 11px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.files { list-style: none; margin: 6px 0 0; padding: 0; }
.files li { display: flex; align-items: center; gap: 8px; padding: 4px 0; font-size: 12px; }
.files .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bar { width: 80px; height: 4px; border-radius: 99px; background: var(--line); overflow: hidden; }
.bar span { display: block; height: 100%; width: 0; background: var(--primary); transition: width 0.15s; }
.error { margin: 12px 0 0; padding: 8px 12px; border-radius: 6px; background: var(--error-bg); color: var(--error); font-size: 12px; font-weight: 500; }
.foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--line); }
.button { height: 35px; padding: 0 18px; border-radius: 6px; font-size: 14px; font-weight: 700; border: 1px solid var(--field); background: var(--surface); }
.button:hover { background: var(--surface-hover); }
.button.primary { border-color: var(--primary); background: var(--primary); color: #fff; padding: 0 22px; }
.button.primary:hover { background: var(--primary-dark); }
.button:disabled { cursor: wait; opacity: 0.7; }
.button.small { height: auto; min-height: 30px; padding: 5px 12px; font-size: 12.5px; line-height: 1.25; text-align: start; }
.shot[data-state="idle"] .shot-preview { display: none; }
.shot-body .hint { margin-top: 4px; }
.shot-preview { gap: 6px; flex-direction: column; }
.spinner { width: 18px; height: 18px; border: 2px solid var(--line); border-top-color: var(--primary); border-radius: 50%; animation: echo-spin 0.8s linear infinite; }
@keyframes echo-spin { to { transform: rotate(360deg); } }
a.button { display: inline-flex; align-items: center; justify-content: center; text-decoration: none; color: var(--ink); }
.support { margin-top: 20px; }
.support h3 { margin: 0; font-size: 15px; font-weight: 700; }
.support-text { margin: 4px 0 0; color: var(--muted); }
.support-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.button.square { display: inline-flex; align-items: center; justify-content: center; width: 35px; padding: 0; color: var(--primary-text); }
.or { margin: 12px 0; color: var(--muted); font-size: 12px; }
.sent { position: relative; display: flex; flex-direction: column; align-items: center; text-align: center; padding: 14px 8px 2px; }
.sent-close { position: absolute; top: -10px; right: -12px; }
.sent-icon { display: flex; align-items: center; justify-content: center; width: 52px; height: 52px; border-radius: 50%; background: var(--success-bg); color: var(--success); margin-bottom: 14px; }
.sent h2 { font-size: 19px; line-height: 24px; }
.sent p { margin: 6px 0 0; color: var(--muted); font-size: 13.5px; }
.sent p strong { color: var(--ink); font-weight: 700; font-variant-numeric: tabular-nums; padding: 1px 6px; border-radius: 4px; background: var(--track); }
.sent-actions { display: flex; gap: 8px; margin-top: 22px; }
`;
