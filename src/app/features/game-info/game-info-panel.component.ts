import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { GameInfoStore } from './game-info.store';
import { GameCandidate } from './game-info.types';
import { describeCandidate, getPlaytimes, getScores } from './game-info.utils';

/** Szczegóły z IGDB w podglądzie gry i formularzu listy życzeń, z możliwością wskazania właściwej gry. */
@Component({
  selector: 'app-game-info-panel',
  imports: [FormsModule, ButtonModule, CardModule, DialogModule, InputTextModule],
  templateUrl: './game-info-panel.component.html',
  styleUrl: './game-info-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameInfoPanelComponent {
  private readonly store = inject(GameInfoStore);

  readonly recordId = input.required<string>();
  readonly title = input.required<string>();

  readonly entry = computed(() => this.store.entriesById().get(this.recordId()) ?? null);
  readonly info = computed(() => this.entry()?.igdb ?? null);
  readonly scores = computed(() => {
    const info = this.info();
    return info ? getScores(info) : [];
  });
  readonly playtimes = computed(() => {
    const info = this.info();
    return info ? getPlaytimes(info) : [];
  });

  readonly dialogVisible = signal(false);
  readonly query = signal('');
  readonly candidates = signal<GameCandidate[] | null>(null);
  readonly searching = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly describe = describeCandidate;

  openDialog(): void {
    this.query.set(this.title());
    this.candidates.set(null);
    this.error.set(null);
    this.dialogVisible.set(true);
    void this.search();
  }

  async search(): Promise<void> {
    const title = this.query().trim();
    if (!title || this.searching()) {
      return;
    }
    this.searching.set(true);
    this.error.set(null);
    try {
      this.candidates.set(await this.store.search(title));
    } catch {
      this.error.set('Nie udało się wyszukać gry. Spróbuj ponownie za chwilę.');
    } finally {
      this.searching.set(false);
    }
  }

  async choose(igdbId: number | null): Promise<void> {
    if (this.saving()) {
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.store.choose(this.recordId(), igdbId);
      this.dialogVisible.set(false);
    } catch {
      this.error.set('Nie udało się zapisać wyboru. Spróbuj ponownie za chwilę.');
    } finally {
      this.saving.set(false);
    }
  }
}
