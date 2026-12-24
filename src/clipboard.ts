/** Set while a table has unsaved edits, so background refreshes leave it alone. */
export const editing = { dirty: false };

/** Copy straight away, inside the click: works in the app window as well as in a browser. */
export function copyText(text: string) {
  const el = document.createElement("textarea");
  el.value = text;
  el.style.position = "fixed";
  el.style.opacity = "0";
  document.body.append(el);
  el.select();
  document.execCommand("copy");
  el.remove();
}
