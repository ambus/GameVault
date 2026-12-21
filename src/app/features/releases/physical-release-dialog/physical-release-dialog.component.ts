import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { autosaveDraft, removeDraft, restoreDraft } from '../../../core/drafts/form-draft';
import { formatDateToIsoDate, parseIsoDateToLocalDate } from '../../../core/utils/date.utils';
import { DraftNoticeComponent } from '../../shared/draft-notice/draft-notice.component';
import {
  PLATFORM_LABELS,
  PhysicalRelease,
  PhysicalReleaseDraft,
  ReleasePlatform,
} from '../releases.types';

export interface PhysicalReleaseSaveEvent {
  id?: string;
  draft: PhysicalReleaseDraft;
}

@Component({
  selector: 'app-physical-release-dialog',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    DatePickerModule,
    DialogModule,
    InputTextModule,
    SelectModule,
    TextareaModule,
    DraftNoticeComponent,
  ],
  templateUrl: './physical-release-dialog.component.html',
  styleUrl: './physical-release-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PhysicalReleaseDialogComponent {
  private readonly fb = inject(FormBuilder);

  readonly visible = model(false);
  /** Edytowane wydanie lub wartości startowe (np. z premiery Nintendo). */
  readonly initial = input<Partial<PhysicalRelease> | null>(null);
  readonly saving = input(false);
  readonly save = output<PhysicalReleaseSaveEvent>();

  readonly platformOptions = (Object.keys(PLATFORM_LABELS) as ReleasePlatform[]).map((value) => ({
    label: `Nintendo ${PLATFORM_LABELS[value]}`,
    value,
  }));

  readonly isEdit = signal(false);
  /** Kiedy zapisano szkic odtworzony w tym oknie */
  readonly restoredDraftAt = signal<string | null>(null);
  private draftKey: string | null = null;

  readonly form = this.fb.group({
    title: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(200)]),
    platform: this.fb.control<ReleasePlatform | null>(null, Validators.required),
    releaseDate: this.fb.control<Date | null>(null, Validators.required),
    edition: this.fb.nonNullable.control('', Validators.maxLength(120)),
    store: this.fb.nonNullable.control('', Validators.maxLength(120)),
    link: this.fb.nonNullable.control('', Validators.pattern(/^https?:\/\/\S+$/)),
    note: this.fb.nonNullable.control('', Validators.maxLength(500)),
  });

  constructor() {
    effect((onCleanup) => {
      if (!this.visible()) {
        // Okno zamyka tylko zapis albo rezygnacja, więc szkic jest już niepotrzebny
        this.discardDraft();
        return;
      }
      const initial = this.initial();
      this.isEdit.set(Boolean(initial?.id));
      this.resetForm();

      const draftKey = `release_${initial?.id ?? `new_${initial?.title ?? ''}`}`;
      this.draftKey = draftKey;
      this.restoredDraftAt.set(restoreDraft(draftKey, this.form));
      const autosave = autosaveDraft(draftKey, this.form);
      onCleanup(() => autosave.unsubscribe());
    });
  }

  onDiscardRestoredDraft(): void {
    this.resetForm();
    if (this.draftKey !== null) {
      removeDraft(this.draftKey);
    }
    this.restoredDraftAt.set(null);
  }

  private discardDraft(): void {
    if (this.draftKey !== null) {
      removeDraft(this.draftKey);
      this.draftKey = null;
    }
  }

  private resetForm(): void {
    const initial = this.initial();
    this.form.reset({
      title: initial?.title ?? '',
      platform: initial?.platform ?? null,
      releaseDate: parseIsoDateToLocalDate(initial?.releaseDate),
      edition: initial?.edition ?? '',
      store: initial?.store ?? '',
      link: initial?.link ?? '',
      note: initial?.note ?? '',
    });
  }

  isInvalid(controlName: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[controlName];
    return control.invalid && (control.dirty || control.touched);
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { title, platform, releaseDate, edition, store, link, note } = this.form.getRawValue();
    if (!platform || !releaseDate) {
      return;
    }
    const initial = this.initial();
    this.save.emit({
      id: initial?.id,
      draft: {
        title: title.trim(),
        platform,
        releaseDate: formatDateToIsoDate(releaseDate),
        edition: edition.trim(),
        store: store.trim(),
        link: link.trim(),
        note: note.trim(),
        nintendoId: initial?.nintendoId,
      },
    });
  }

  close(): void {
    this.visible.set(false);
  }
}
