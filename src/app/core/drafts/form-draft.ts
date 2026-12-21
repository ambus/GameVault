import { FormGroup } from '@angular/forms';
import { ToastMessageOptions } from 'primeng/api';
import { Subscription, debounceTime, filter, fromEvent, merge } from 'rxjs';
import { readCache, removeCache, writeCache } from '../appwrite/local-cache';
import { formatDateToIsoDate, parseIsoDateToLocalDate } from '../utils/date.utils';

/**
 * Szkic formularza na urządzeniu: pola zmienione przez użytkownika, do odtworzenia
 * po przeładowaniu strony (telefon potrafi wyrzucić kartę z pamięci) albo przypadkowym wyjściu.
 */
interface FormDraft {
  savedAt: string;
  values: Record<string, unknown>;
}

const KEY_PREFIX = 'draft_';
const FAILED_KEY_PREFIX = 'draft-failed_';
const AUTOSAVE_DELAY_MS = 300;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Zapisuje zmienione pola; bez zmian nie rusza istniejącego szkicu. */
export function saveDraft(key: string, form: FormGroup): void {
  const draft = createDraft(form);
  if (!draft) {
    return;
  }
  // Samo otwarcie formularza ze szkicem nie odświeża jego daty
  const previous = readCache<FormDraft>(KEY_PREFIX + key);
  if (JSON.stringify(previous?.values) !== JSON.stringify(draft.values)) {
    writeCache(KEY_PREFIX + key, draft);
  }
}

/**
 * Wpisuje szkic do formularza i oznacza te pola jako zmienione.
 * Zwraca czas zapisu szkicu albo `null`, gdy nie było czego odtwarzać.
 */
export function restoreDraft(key: string, form: FormGroup): string | null {
  const draft = readDraft(key) ?? takeFailedDraft(key);
  if (!draft) {
    return null;
  }

  const restored = Object.entries(draft.values).filter(([name]) => name in form.controls);
  for (const [name, value] of restored) {
    const control = form.controls[name];
    control.markAsDirty();
    control.setValue(fromStoredValue(value));
  }
  return restored.length ? draft.savedAt : null;
}

export function removeDraft(key: string): void {
  removeCache(KEY_PREFIX + key);
}

/**
 * Zdejmuje szkic na czas zapisu na serwerze. Zwrócona funkcja przywraca go, gdy zapis się nie udał.
 * Trafia wtedy do osobnej kolejki, bo użytkownik może już wypełniać następny taki sam formularz.
 */
export function takeDraft(key: string, form: FormGroup): () => void {
  const draft = createDraft(form);
  removeDraft(key);
  return () => {
    if (draft) {
      writeCache(FAILED_KEY_PREFIX + key, [...readFailedDrafts(key), draft]);
    }
  };
}

/** Komunikat o nieudanym zapisie formularza, którego dane wróciły do szkicu. */
export function getSaveFailedMessage(name: string | undefined): ToastMessageOptions {
  return {
    severity: 'error',
    summary: name ? `Nie zapisano: ${name}` : 'Nie zapisano zmian',
    detail:
      'Wpisane dane wrócą, gdy otworzysz ten formularz ponownie. Sprawdź połączenie z internetem i zapisz jeszcze raz.',
    life: 10000,
  };
}

/** Zapisuje szkic chwilę po każdej zmianie i od razu, gdy strona znika z ekranu. */
export function autosaveDraft(key: string, form: FormGroup): Subscription {
  const pageHidden$ = fromEvent(document, 'visibilitychange').pipe(
    filter(() => document.visibilityState === 'hidden'),
  );
  return merge(form.valueChanges.pipe(debounceTime(AUTOSAVE_DELAY_MS)), pageHidden$).subscribe(() =>
    saveDraft(key, form),
  );
}

function createDraft(form: FormGroup): FormDraft | null {
  const values = Object.fromEntries(
    Object.entries(form.controls)
      .filter(([, control]) => control.dirty)
      .map(([name, control]) => [name, toStoredValue(control.value)]),
  );
  return Object.keys(values).length ? { savedAt: new Date().toISOString(), values } : null;
}

function isFresh(draft: FormDraft): boolean {
  return Date.now() - Date.parse(draft.savedAt) <= MAX_AGE_MS;
}

function readDraft(key: string): FormDraft | null {
  const draft = readCache<FormDraft>(KEY_PREFIX + key);
  if (draft && !isFresh(draft)) {
    removeDraft(key);
    return null;
  }
  return draft;
}

function readFailedDrafts(key: string): FormDraft[] {
  return (readCache<FormDraft[]>(FAILED_KEY_PREFIX + key) ?? []).filter(isFresh);
}

/** Najstarszy nieudany zapis staje się zwykłym szkicem; kolejne czekają na następne otwarcie. */
function takeFailedDraft(key: string): FormDraft | null {
  const [draft, ...remaining] = readFailedDrafts(key);
  if (remaining.length) {
    writeCache(FAILED_KEY_PREFIX + key, remaining);
  } else {
    removeCache(FAILED_KEY_PREFIX + key);
  }
  if (!draft) {
    return null;
  }
  writeCache(KEY_PREFIX + key, draft);
  return draft;
}

// JSON zapisałby datę w UTC, czyli w Polsce jako poprzedni dzień
function toStoredValue(value: unknown): unknown {
  return value instanceof Date ? { localDate: formatDateToIsoDate(value) } : value;
}

function fromStoredValue(value: unknown): unknown {
  return value !== null && typeof value === 'object' && 'localDate' in value
    ? parseIsoDateToLocalDate(value.localDate)
    : value;
}
