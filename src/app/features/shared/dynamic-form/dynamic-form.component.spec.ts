import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GAME_FORM_FIELDS } from '../../games/schema/games-form.schema';
import { DynamicFormComponent } from './dynamic-form.component';
import { DynamicFieldConfig } from './dynamic-form.types';

const SAVED_GAME: Record<string, unknown> = {
  id: 'g1',
  type: 'game',
  name: 'Zelda',
  genre: 'RPG',
  platform: 'PC',
  version: 'digital',
  digitalStore: 'steam',
  purchasePrice: 100,
  purchaseDate: '2024-05-02',
  status: null,
  completionDate: null,
  isBorrowed: null,
  isBorrowedFrom: null,
  tags: null,
};

describe('DynamicFormComponent', () => {
  let fixture: ComponentFixture<DynamicFormComponent>;
  let submitted: Record<string, unknown>[];

  function setup(initialValue: Record<string, unknown> = SAVED_GAME, recordId = 'g1'): void {
    fixture = TestBed.createComponent(DynamicFormComponent);
    fixture.componentRef.setInput('fields', GAME_FORM_FIELDS);
    fixture.componentRef.setInput('initialValue', initialValue);
    fixture.componentRef.setInput('recordId', recordId);
    submitted = [];
    fixture.componentInstance.submitted.subscribe((value) => submitted.push(value));
    fixture.detectChanges();
  }

  /** Zmiana wartości tak, jakby zrobił ją użytkownik */
  function edit(name: string, value: unknown): void {
    const control = fixture.componentInstance.form.get(name)!;
    control.setValue(value);
    control.markAsDirty();
    fixture.detectChanges();
  }

  function valueOf(name: string): unknown {
    return fixture.componentInstance.form.get(name)!.value;
  }

  function visibleLabels(): string[] {
    return GAME_FORM_FIELDS.filter((field) => fixture.componentInstance.isFieldVisible(field)).map(
      (field) => field.label,
    );
  }

  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  describe('odświeżenie danych w trakcie edycji', () => {
    it('powinien zachować wpisane dane po odświeżeniu listy opcji', () => {
      // Arrange
      setup({ type: 'game' });
      edit('name', 'Moja nowa gra');

      // Act — tak wygląda powrót na kartę przeglądarki
      const refreshedFields: DynamicFieldConfig[] = GAME_FORM_FIELDS.map((field) => ({ ...field }));
      fixture.componentRef.setInput('fields', refreshedFields);
      fixture.detectChanges();

      // Assert
      expect(valueOf('name')).toBe('Moja nowa gra');
    });

    it('powinien odświeżyć tylko pola, których użytkownik nie zmienił', () => {
      // Arrange
      setup();
      edit('name', 'Zmieniona nazwa');

      // Act
      fixture.componentRef.setInput('initialValue', { ...SAVED_GAME, genre: 'FPS' });
      fixture.detectChanges();

      // Assert
      expect(valueOf('name')).toBe('Zmieniona nazwa');
      expect(valueOf('genre')).toBe('FPS');
    });

    it('powinien zacząć od nowa po przejściu do innej gry', () => {
      // Arrange
      setup();
      edit('name', 'Zmieniona nazwa');

      // Act
      fixture.componentRef.setInput('initialValue', { ...SAVED_GAME, id: 'g2', name: 'DLC' });
      fixture.componentRef.setInput('recordId', 'g2');
      fixture.detectChanges();

      // Assert
      expect(valueOf('name')).toBe('DLC');
      expect(fixture.componentInstance.isFieldDirty('name')).toBe(false);
    });
  });

  describe('pola warunkowe', () => {
    it('powinien traktować null z bazy jako niezaznaczone pole', () => {
      setup();

      expect(valueOf('isBorrowedFrom')).toBe(false);
      expect(visibleLabels()).toEqual(expect.arrayContaining(['Data zakupu', 'Cena zakupu']));
    });

    it('powinien pokazywać cenę zakupu, dopóki wersja to nie abonament', () => {
      setup({ type: 'game' });
      expect(visibleLabels()).toContain('Cena zakupu');

      edit('version', 'subscription');
      expect(visibleLabels()).not.toContain('Cena zakupu');
      expect(visibleLabels()).toContain('Sklep cyfrowy');
    });

    it('powinien pokazywać datę ukończenia tylko dla ukończonej gry, gry bez statusu albo z datą', () => {
      setup({ type: 'game' });
      expect(visibleLabels()).toContain('Data ukończenia');

      edit('status', 'in_progress');
      expect(visibleLabels()).not.toContain('Data ukończenia');

      edit('status', 'completed');
      expect(visibleLabels()).toEqual(
        expect.arrayContaining(['Data ukończenia', 'Czas przejścia (godziny)']),
      );

      edit('completionDate', new Date(2024, 1, 1));
      edit('status', 'in_progress');
      expect(visibleLabels()).toContain('Data ukończenia');
    });
  });

  describe('zapis', () => {
    it('powinien wyczyścić pola, które ukrył użytkownik', () => {
      setup();
      edit('version', 'box_disc');
      edit('isBorrowedFrom', true);

      fixture.componentInstance.submitForm();

      expect(submitted[0]).toMatchObject({
        digitalStore: null,
        purchasePrice: null,
        purchaseDate: '2024-05-02',
      });
    });

    it('nie powinien ruszać ukrytych danych, których edycja nie dotyczyła', () => {
      setup({ ...SAVED_GAME, version: 'box_disc' });
      edit('comment', 'nowy komentarz');

      fixture.componentInstance.submitForm();

      expect(submitted[0]).toMatchObject({ digitalStore: 'steam', comment: 'nowy komentarz' });
    });

    it('powinien zachować datę premiery po zmianie statusu preorderu', () => {
      setup({ ...SAVED_GAME, status: 'preordered', releaseDate: '2027-03-01' });
      edit('status', 'ready_to_play');

      fixture.componentInstance.submitForm();

      expect(submitted[0]['releaseDate']).toBe('2027-03-01');
    });

    it('powinien pokazać błędy pustych wymaganych pól i nie zapisać', () => {
      setup({ type: 'game' });

      fixture.componentInstance.submitForm();
      fixture.detectChanges();

      const errors = (fixture.nativeElement as HTMLElement).querySelectorAll('.p-error');
      expect(submitted).toEqual([]);
      expect(errors.length).toBe(3); // nazwa, gatunek, platforma
      expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    });

    it('nie powinien blokować zapisu z powodu błędu w ukrytym polu', () => {
      setup();
      edit('purchasePrice', -5);
      edit('version', 'subscription');

      fixture.componentInstance.submitForm();

      expect(submitted.length).toBe(1);
    });
  });
});
