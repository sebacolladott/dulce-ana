const finish = () => {
  window.__TAURI_INTERNALS__?.invoke("finish_startup").catch(console.error);
};

if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
  finish();
} else {
  document.querySelector(".startup").addEventListener("animationend", (event) => {
    if (event.animationName === "splash-out") finish();
  });
}
