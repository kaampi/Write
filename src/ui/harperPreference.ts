import { isEnglishLanguage } from "@core/englishLanguage";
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
export const englishManuscript = isEnglishLanguage;
