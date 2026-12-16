export function confirm(title: string, body: string, _label: string, action: () => void) {
  if (typeof window !== "undefined" && window.confirm(`${title}\n\n${body}`)) action();
}

export function notify(title: string, body: string) {
  if (typeof window !== "undefined") window.alert(`${title}\n\n${body}`);
}
