const button = document.querySelector('#copy-prompt');
const promptBox = document.querySelector('#setup-prompt');
const status = document.querySelector('#copy-status');
button.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(promptBox.value);
    status.textContent = 'Copied.';
  } catch {
    promptBox.focus();
    promptBox.select();
    status.textContent = 'Selected. Press Ctrl+C to copy.';
  }
});
