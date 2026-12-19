document.querySelectorAll("[data-copy]").forEach((button) => {
  const box = document.querySelector(button.getAttribute("data-copy"));
  const status = document.querySelector(button.getAttribute("data-status"));
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(box.value);
      status.textContent = "Copied.";
    } catch {
      box.focus();
      box.select();
      status.textContent = "Selected. Press Ctrl+C to copy.";
    }
  });
});
