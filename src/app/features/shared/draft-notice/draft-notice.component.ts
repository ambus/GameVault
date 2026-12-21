import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';

/** Informacja, że formularz zawiera dane odtworzone ze szkicu, z możliwością ich odrzucenia. */
@Component({
  selector: 'app-draft-notice',
  imports: [ButtonModule, MessageModule],
  template: `
    <p-message severity="info">
      <div class="draft-notice">
        <span>Przywrócono niezapisane zmiany ({{ savedAtLabel() }}).</span>
        <p-button
          label="Odrzuć szkic"
          size="small"
          severity="info"
          [outlined]="true"
          (onClick)="discard.emit()"
        />
      </div>
    </p-message>
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 1rem;
    }

    .draft-notice {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 1rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DraftNoticeComponent {
  readonly savedAt = input.required<string>();
  readonly discard = output<void>();

  readonly savedAtLabel = computed(() =>
    new Date(this.savedAt()).toLocaleString('pl-PL', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }),
  );
}
