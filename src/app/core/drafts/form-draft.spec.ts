import { FormControl, FormGroup } from '@angular/forms';
import { autosaveDraft, removeDraft, restoreDraft, saveDraft, takeDraft } from './form-draft';

function createForm(): FormGroup {
  return new FormGroup({
    name: new FormControl<string | null>('Zelda'),
    date: new FormControl<Date | null>(null),
    comment: new FormControl<string | null>(null),
  });
}

function edit(form: FormGroup, name: string, value: unknown): void {
  form.controls[name].markAsDirty();
  form.controls[name].setValue(value);
}

describe('form-draft', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 21, 12, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('powinien odtworzyć tylko zmienione pola, z datą bez przesunięcia o strefę czasową', () => {
    // Arrange
    const form = createForm();
    edit(form, 'date', new Date(2026, 0, 5));
    saveDraft('g1', form);

    // Act
    const reopened = createForm();
    reopened.controls['name'].setValue('Nowsza nazwa z serwera');
    const savedAt = restoreDraft('g1', reopened);

    // Assert
    expect(savedAt).toBe(new Date(2026, 11, 21, 12, 0).toISOString());
    expect(reopened.value).toEqual({
      name: 'Nowsza nazwa z serwera',
      date: new Date(2026, 0, 5),
      comment: null,
    });
    expect(reopened.controls['date'].dirty).toBe(true);
    expect(reopened.controls['name'].dirty).toBe(false);
  });

  it('nie powinien zapisywać formularza bez zmian ani mieszać szkiców różnych gier', () => {
    const form = createForm();
    saveDraft('g1', form);
    edit(form, 'name', 'Inna');
    saveDraft('g2', form);

    expect(restoreDraft('g1', createForm())).toBeNull();
    expect(restoreDraft('g2', createForm())).not.toBeNull();
  });

  it('powinien usunąć szkic na żądanie i po 7 dniach', () => {
    const form = createForm();
    edit(form, 'name', 'Inna');
    saveDraft('g1', form);
    saveDraft('g2', form);

    removeDraft('g1');
    expect(restoreDraft('g1', createForm())).toBeNull();

    vi.setSystemTime(new Date(2026, 11, 29));
    expect(restoreDraft('g2', createForm())).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it('nie powinien odświeżać daty szkicu bez nowych zmian', () => {
    const form = createForm();
    edit(form, 'name', 'Inna');
    saveDraft('g1', form);

    vi.setSystemTime(new Date(2026, 11, 22));
    saveDraft('g1', form);

    expect(restoreDraft('g1', createForm())).toBe(new Date(2026, 11, 21, 12, 0).toISOString());
  });

  it('powinien zdjąć szkic na czas zapisu i oddać go tylko po nieudanym zapisie', () => {
    // Arrange
    const form = createForm();
    edit(form, 'name', 'Hades');
    saveDraft('new', form);

    // Act
    const restoreAfterFailure = takeDraft('new', form);
    expect(restoreDraft('new', createForm())).toBeNull();
    restoreAfterFailure();

    // Assert
    const reopened = createForm();
    expect(restoreDraft('new', reopened)).not.toBeNull();
    expect(reopened.value.name).toBe('Hades');
  });

  it('nieudany zapis nie powinien nadpisać następnego formularza ani innych nieudanych zapisów', () => {
    // Arrange — dwa zapisy kończą się błędem, gdy użytkownik wypełnia już trzeci formularz
    const [first, second, third] = ['Pierwsza', 'Druga', 'Trzecia'].map((name) => {
      const form = createForm();
      edit(form, 'name', name);
      return form;
    });
    const restoreFirst = takeDraft('new', first);
    const restoreSecond = takeDraft('new', second);
    restoreFirst();
    restoreSecond();
    saveDraft('new', third);

    // Act — każde otwarcie kończy się udanym zapisem
    const names = Array.from({ length: 4 }, () => {
      const form = createForm();
      const savedAt = restoreDraft('new', form);
      removeDraft('new');
      return savedAt && form.value.name;
    });

    // Assert
    expect(names).toEqual(['Trzecia', 'Pierwsza', 'Druga', null]);
    expect(localStorage.length).toBe(0);
  });

  it('powinien zapisywać chwilę po zmianie, a po zakończeniu przestać', () => {
    const form = createForm();
    const autosave = autosaveDraft('g1', form);

    edit(form, 'name', 'Inna');
    expect(restoreDraft('g1', createForm())).toBeNull();
    vi.advanceTimersByTime(300);
    expect(restoreDraft('g1', createForm())).not.toBeNull();

    removeDraft('g1');
    autosave.unsubscribe();
    edit(form, 'name', 'Jeszcze inna');
    vi.advanceTimersByTime(300);
    expect(restoreDraft('g1', createForm())).toBeNull();
  });
});
