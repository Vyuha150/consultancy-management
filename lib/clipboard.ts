/** Copy text, falling back to a prompt where the browser blocks clipboard access. */
export async function copyText(text: string, message: string) {
  try {
    await navigator.clipboard.writeText(text);
    alert(message);
  } catch {
    window.prompt('Copy this:', text);
  }
}
