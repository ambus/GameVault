import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { CheckboxModule } from 'primeng/checkbox';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MultiSelectModule } from 'primeng/multiselect';
import { RatingModule } from 'primeng/rating';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { Subscription } from 'rxjs';
import {
  autosaveDraft,
  removeDraft,
  restoreDraft,
  saveDraft,
  takeDraft,
} from '../../../core/drafts/form-draft';
import { formatDateToIsoDate, parseIsoDateToLocalDate } from '../../../core/utils/date.utils';
import {
  UnsupportedImageError,
  readImageFileAsCoverDataUrl,
} from '../../../core/utils/image.utils';
import { DraftNoticeComponent } from '../draft-notice/draft-notice.component';
import { DynamicFieldCondition, DynamicFieldConfig } from './dynamic-form.types';

/** Znak dziesiętny przeglądarki: tylko jego przyjmuje pole liczbowe PrimeNG */
const DECIMAL_SIGN = (1.1).toLocaleString().charAt(1);

function getConditions(field: DynamicFieldConfig): DynamicFieldCondition[] {
  if (!field.showWhen) {
    return [];
  }
  if (Array.isArray(field.showWhen)) {
    return field.showWhen;
  }
  return 'conditions' in field.showWhen ? field.showWhen.conditions : [field.showWhen];
}

@Component({
  standalone: true,
  selector: 'app-dynamic-form',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    InputTextModule,
    TextareaModule,
    InputNumberModule,
    DatePickerModule,
    SelectModule,
    MultiSelectModule,
    CardModule,
    AutoCompleteModule,
    RatingModule,
    CheckboxModule,
    DraftNoticeComponent,
  ],
  templateUrl: './dynamic-form.component.html',
  styleUrl: './dynamic-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DynamicFormComponent {
  readonly #fb = inject(FormBuilder);
  readonly #cdr = inject(ChangeDetectorRef);
  readonly #host = inject<ElementRef<HTMLElement>>(ElementRef);

  fields = input.required<DynamicFieldConfig[]>();
  initialValue = input<Record<string, unknown> | null>(null);
  /** Nazwa szkicu, osobna dla każdego rekordu: jej zmiana zaczyna formularz od nowa */
  draftKey = input.required<string>();
  submitted = output<Record<string, unknown>>();

  form!: FormGroup;
  readonly ratingValues = signal<Record<string, number | null>>({});
  /** Kiedy zapisano szkic odtworzony w tym formularzu */
  readonly restoredDraftAt = signal<string | null>(null);
  /** Szkic bieżącego formularza; `draftKey()` może już wskazywać następny rekord */
  private activeDraftKey: string | null = null;
  private autosave: Subscription | null = null;

  /** Zmienia się tylko z zestawem pól, a nie np. z listą opcji odświeżoną z serwera */
  private readonly fieldNames = computed(() =>
    this.fields()
      .map((field) => field.name)
      .join(),
  );

  isFieldVisible(field: DynamicFieldConfig): boolean {
    if (!field.showWhen) {
      return true;
    }

    const conditions = getConditions(field);
    const logic = 'logic' in field.showWhen ? field.showWhen.logic : 'AND';

    const checkCondition = (condition: DynamicFieldCondition) => {
      const control = this.form.get(condition.field);
      if (!control) {
        return false;
      }

      const value = control.value;
      const targetValue = condition.value;
      const operator = condition.operator || 'EQUALS';

      switch (operator) {
        case 'EQUALS':
          if (Array.isArray(targetValue)) {
            return targetValue.includes(value);
          }
          return value === targetValue;
        case 'NOT_EQUALS':
          if (Array.isArray(targetValue)) {
            return !targetValue.includes(value);
          }
          return value !== targetValue;
        case 'NOT_EMPTY':
          return (
            value !== null &&
            value !== undefined &&
            value !== '' &&
            (!Array.isArray(value) || value.length > 0)
          );
        case 'EMPTY':
          return (
            value === null ||
            value === undefined ||
            value === '' ||
            (Array.isArray(value) && value.length === 0)
          );
        case 'CONTAINS':
          return Array.isArray(value) && value.includes(targetValue);
        default:
          return false;
      }
    };

    if (logic === 'OR') {
      return conditions.some((c) => checkCondition(c));
    }
    return conditions.every((c) => checkCondition(c));
  }

  constructor() {
    // Formularz powstaje od nowa tylko dla innego zestawu pól albo innego rekordu.
    // Lista gier odświeża się m.in. po powrocie na kartę przeglądarki i nie może kasować wpisanych danych.
    effect(() => {
      this.fieldNames();
      this.draftKey();
      untracked(() => this.buildForm());
    });

    effect(() => {
      const value = this.initialValue();
      if (value) {
        untracked(() => this.updatePristineFields(value));
      }
    });

    inject(DestroyRef).onDestroy(() => this.closeDraft());
  }

  /** Kończy pracę ze szkicem bieżącego formularza, zapisując ostatnie zmiany. */
  private closeDraft(): void {
    this.autosave?.unsubscribe();
    if (this.activeDraftKey !== null) {
      saveDraft(this.activeDraftKey, this.form);
    }
  }

  /** Usuwa szkic: dane zostały zapisane albo użytkownik z nich zrezygnował. */
  discardDraft(): void {
    this.form.markAsPristine();
    removeDraft(this.draftKey());
  }

  /** Zdejmuje szkic na czas zapisu; zwrócona funkcja przywraca go, gdy zapis się nie udał. */
  takeDraft(): () => void {
    const restore = takeDraft(this.draftKey(), this.form);
    this.form.markAsPristine();
    return restore;
  }

  onDiscardRestoredDraft(): void {
    this.discardDraft();
    this.buildForm();
  }

  /** Wczytuje świeże dane do pól, których użytkownik nie zmienił. */
  private updatePristineFields(value: Record<string, unknown>): void {
    for (const field of this.fields()) {
      const control = this.form.get(field.name);
      if (!control || control.dirty || !(field.name in value)) {
        continue;
      }
      const nextValue = this.toControlValue(field, value[field.name]);
      if (JSON.stringify(nextValue) !== JSON.stringify(control.value)) {
        control.setValue(nextValue);
      }
    }
  }

  /** Zamienia wartość z bazy na wartość kontrolki; puste kolumny przychodzą jako `null`. */
  private toControlValue(field: DynamicFieldConfig, value: unknown): unknown {
    switch (field.type) {
      case 'checkbox':
        return value ?? false;
      case 'multiselect':
        return value ?? [];
      case 'tags':
        return typeof value === 'string'
          ? value
              .split(',')
              .map((tag) => tag.trim())
              .filter((tag) => tag.length > 0)
          : (value ?? []);
      case 'date':
        return typeof value === 'string' ? parseIsoDateToLocalDate(value) : (value ?? null);
      default:
        return value ?? null;
    }
  }

  private buildForm(): void {
    this.closeDraft();
    const controls: Record<string, unknown> = {};
    const initial = this.initialValue() ?? {};
    const ratingValues: Record<string, number | null> = {};

    for (const field of this.fields()) {
      const value = this.toControlValue(field, initial[field.name]);
      controls[field.name] = [value, field.validators ?? []];

      if (field.type === 'rating') {
        ratingValues[field.name] = value !== null ? Number(value) : null;
      }
    }

    this.form = this.#fb.group(controls);
    this.ratingValues.set(ratingValues);

    // Subskrypcja valueChanges dla pól rating
    for (const field of this.fields()) {
      if (field.type === 'rating') {
        const control = this.form.get(field.name);
        if (control) {
          control.valueChanges.subscribe((value) => {
            const ratingValue = value !== null && value !== undefined ? Number(value) : null;
            this.ratingValues.update((current) => ({
              ...current,
              [field.name]: ratingValue,
            }));
            this.#cdr.markForCheck();
          });
        }
      }
    }

    // Subskrypcja valueChanges dla pól z warunkowym wyświetlaniem
    for (const field of this.fields()) {
      for (const condition of getConditions(field)) {
        this.form.get(condition.field)?.valueChanges.subscribe(() => this.#cdr.markForCheck());
      }
    }

    this.activeDraftKey = this.draftKey();
    this.restoredDraftAt.set(restoreDraft(this.activeDraftKey, this.form));
    this.autosave = autosaveDraft(this.activeDraftKey, this.form);
  }

  onSubmit(): void {
    const visibleFields = this.fields().filter((field) => this.isFieldVisible(field));
    const invalidField = visibleFields.find((field) => this.form.get(field.name)?.invalid);
    if (invalidField) {
      this.form.markAllAsTouched();
      this.#cdr.markForCheck();
      this.scrollToField(invalidField.name);
      return;
    }

    const formValue = { ...this.form.value };
    const visibleNames = new Set(visibleFields.map((field) => field.name));

    // Konwersja Date na string dla pól typu date
    for (const field of this.fields()) {
      if (!visibleNames.has(field.name) && this.isHiddenByUser(field)) {
        formValue[field.name] = this.toControlValue(field, null);
        continue;
      }

      if (field.type === 'date') {
        const val = formValue[field.name];
        if (val instanceof Date) {
          formValue[field.name] = !isNaN(val.getTime()) ? formatDateToIsoDate(val) : null;
        } else if (typeof val === 'string' && val.trim()) {
          const parsed = parseIsoDateToLocalDate(val);
          formValue[field.name] = parsed ? formatDateToIsoDate(parsed) : null;
        } else if (!val) {
          formValue[field.name] = null;
        }
      }

      // Konwersja tablicy tagów na string (opcjonalnie, można też zostawić jako tablicę)
      if (field.type === 'tags' && Array.isArray(formValue[field.name])) {
        const tags = formValue[field.name] as unknown[];
        const tagStrings = tags.map((tag) => (typeof tag === 'string' ? tag : String(tag)));

        // Aktualizuj listę wszystkich tagów
        this.allTags.update((current) => {
          const newTags = [...current];
          tagStrings.forEach((tag) => {
            if (!newTags.includes(tag)) {
              newTags.push(tag);
            }
          });
          return newTags;
        });

        // Można zapisać jako tablicę lub string - zostawiamy jako tablicę
        // formValue[field.name] = tagStrings.join(',');
      }
    }

    this.submitted.emit(formValue);
    this.discardDraft();
  }

  // Publiczna metoda do wywołania submit z zewnątrz
  submitForm(): void {
    this.onSubmit();
  }

  /**
   * Pole zniknęło, bo użytkownik zmienił pole, od którego zależy (np. „Cyfrowa” → „Pudełko płyta”),
   * więc jego wartość jest nieaktualna. Ukryte dane, których ta edycja nie dotyczyła, zostają.
   */
  private isHiddenByUser(field: DynamicFieldConfig): boolean {
    return getConditions(field).some((condition) => this.isFieldDirty(condition.field));
  }

  private scrollToField(fieldName: string): void {
    this.#host.nativeElement
      .querySelector(`[data-field="${fieldName}"]`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  isFieldRequired(field: DynamicFieldConfig): boolean {
    return field.validators?.some((v) => v.name === 'required') ?? false;
  }

  isFieldInvalid(fieldName: string): boolean {
    const control = this.form.get(fieldName);
    return control ? control.invalid && control.touched : false;
  }

  isFieldDirty(fieldName: string): boolean {
    const control = this.form.get(fieldName);
    return control ? control.dirty : false;
  }

  getFieldError(fieldName: string): string {
    const control = this.form.get(fieldName);
    if (!control || !control.errors) {
      return '';
    }

    if (control.errors['required']) {
      return 'To pole jest wymagane';
    }
    if (control.errors['minlength']) {
      return `Minimalna długość to ${control.errors['minlength'].requiredLength} znaków`;
    }
    if (control.errors['min']) {
      return `Minimalna wartość to ${control.errors['min'].min}`;
    }
    if (control.errors['max']) {
      return `Maksymalna wartość to ${control.errors['max'].max}`;
    }
    if (control.errors['unsupportedImage']) {
      return 'Nieobsługiwany format obrazu — wybierz JPG, PNG lub WebP';
    }

    return 'Nieprawidłowa wartość';
  }

  getFieldValue(fieldName: string): number | null {
    const control = this.form.get(fieldName);
    if (!control) {
      return null;
    }
    const value = control.value;
    return value !== null && value !== undefined ? Number(value) : null;
  }

  getRatingDisplay(fieldName: string, maxStars: number = 10): string {
    const value = this.ratingValues()[fieldName];
    if (value === null || value === undefined) {
      return `0/${maxStars}`;
    }
    return `${value}/${maxStars}`;
  }

  getImageUrl(fieldName: string): string | null {
    const control = this.form.get(fieldName);
    if (!control) {
      return null;
    }
    const value = control.value;
    if (!value || typeof value !== 'string') {
      return null;
    }

    const trimmedValue = value.trim();

    // Sprawdź czy to URL (http://, https://, //)
    if (
      trimmedValue.startsWith('http://') ||
      trimmedValue.startsWith('https://') ||
      trimmedValue.startsWith('//')
    ) {
      return trimmedValue;
    }

    // Sprawdź czy to Base64
    if (trimmedValue.startsWith('data:image/')) {
      return trimmedValue;
    }

    // Jeśli zaczyna się od base64 bez prefiksu, dodaj prefiks
    if (trimmedValue.startsWith('/9j/') || trimmedValue.startsWith('iVBORw0KGgo')) {
      // JPEG lub PNG w Base64
      const mimeType = trimmedValue.startsWith('/9j/') ? 'image/jpeg' : 'image/png';
      return `data:${mimeType};base64,${trimmedValue}`;
    }

    return null;
  }

  async onFileSelect(event: Event, fieldName: string): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) {
      return;
    }

    const file = input.files[0];
    // Resetuj input, aby można było wybrać ten sam plik ponownie
    input.value = '';

    const control = this.form.get(fieldName);
    if (!control) {
      return;
    }
    try {
      control.setValue(await readImageFileAsCoverDataUrl(file));
    } catch (error) {
      if (!(error instanceof UnsupportedImageError)) {
        throw error;
      }
      control.setErrors({ unsupportedImage: true });
    }
    control.markAsDirty();
    control.markAsTouched();
    this.#cdr.markForCheck();
  }

  clearImage(fieldName: string): void {
    const control = this.form.get(fieldName);
    if (control) {
      control.setValue(null);
      control.markAsDirty();
      this.#cdr.markForCheck();
    }
  }

  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    // Ukryj obraz i pokaż placeholder lub komunikat błędu
    img.style.display = 'none';
    // Opcjonalnie: można dodać placeholder
    const parent = img.parentElement;
    if (parent && !parent.querySelector('.image-error-placeholder')) {
      const placeholder = document.createElement('div');
      placeholder.className = 'image-error-placeholder';
      placeholder.textContent = 'Błąd ładowania obrazu';
      placeholder.style.cssText =
        'display: flex; align-items: center; justify-content: center; height: 100%; color: rgba(255, 255, 255, 0.5); font-size: 0.875rem;';
      parent.appendChild(placeholder);
    }
  }

  /**
   * Kropka i przecinek znaczą to samo. PrimeNG pomija znak inny niż w ustawieniach przeglądarki,
   * więc z „89.50” robiło się 8950; klawisz dziesiętny z klawiatury numerycznej przyjmuje zawsze.
   */
  onNumberKeypress(event: KeyboardEvent): void {
    if ((event.key === '.' || event.key === ',') && event.key !== DECIMAL_SIGN) {
      event.target?.dispatchEvent(new KeyboardEvent('keypress', { code: 'NumpadDecimal' }));
    }
  }

  onFormKeyDown(event: Event): void {
    // Jeśli Enter został naciśnięty w polu tags, zapobiegaj submitowi formularza
    const target = event.target as HTMLElement;
    if (target && target.closest('p-autocomplete')) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  onTagInputKeydown(event: KeyboardEvent, fieldName: string): void {
    // Jeśli naciśnięto Enter, dodaj tag i zapobiegaj submitowi formularza
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();

      const control = this.form.get(fieldName);
      if (!control) {
        return;
      }

      const input = event.target as HTMLInputElement;
      const inputValue = input.value?.trim();

      if (inputValue) {
        const currentTags = (control.value as string[]) || [];
        if (!currentTags.includes(inputValue)) {
          control.setValue([...currentTags, inputValue]);
          control.markAsDirty();
          input.value = '';
        }
      }
    }
  }

  private readonly tagSuggestions = signal<Record<string, string[]>>({});
  private readonly allTags = signal<string[]>([]);

  getTagSuggestions(fieldName: string): string[] {
    return this.tagSuggestions()[fieldName] || [];
  }

  onTagSearch(event: { query: string }, fieldName: string): void {
    const query = event.query?.toLowerCase() || '';
    const currentTags = this.form.get(fieldName)?.value || [];
    const existingTags = Array.isArray(currentTags)
      ? currentTags.map((t: unknown) =>
          typeof t === 'string' ? t.toLowerCase() : String(t).toLowerCase(),
        )
      : [];

    // Filtruj istniejące tagi i dodaj sugestie
    const suggestions = this.allTags()
      .filter(
        (tag) => tag.toLowerCase().includes(query) && !existingTags.includes(tag.toLowerCase()),
      )
      .slice(0, 10);

    this.tagSuggestions.update((current) => ({
      ...current,
      [fieldName]: suggestions,
    }));
  }
}
