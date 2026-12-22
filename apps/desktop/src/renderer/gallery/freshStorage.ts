/**
 * Empties `localStorage` before a state of the gallery is drawn. What an earlier state stored (a switch turned off, a
 * width dragged) must not show in the next one: every state starts as the app does on a fresh machine, so its picture
 * is the same whatever was opened before. Imported for its effect, ahead of every module that reads a stored setting
 * while it loads (the stores of the rooms).
 */
if (new URLSearchParams(location.search).has("state")) localStorage.clear();
