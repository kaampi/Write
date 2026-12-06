import { useSyncExternalStore } from "react";

const key = "storybook.harper.enabled";
function subscribe(update: () => void) {
  window.addEventListener(key, update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener(key, update);
    window.removeEventListener("storage", update);
  };
}
export function useHarperPreference() {
  return useSyncExternalStore(subscribe, () => localStorage.getItem(key) === "true");
}
export function setHarperPreference(enabled: boolean) {
  localStorage.setItem(key, String(enabled));
  window.dispatchEvent(new Event(key));
}
export function englishManuscript(language: string) {
  return /^(?:en(?:[-_][a-z0-9]+)*|english|engelska?|(?:american|british|australian|canadian|indian) english|english \((?:us|uk|au|ca|in|american|british|australian|canadian|indian)\))$/i.test(language.trim());
}
