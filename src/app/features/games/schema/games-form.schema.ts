import { Validators } from '@angular/forms';
import {
  DynamicFieldCondition,
  DynamicFieldConfig,
} from '../../shared/dynamic-form/dynamic-form.types';
import { GENRE_OPTIONS } from './genres';
import { PLATFORM_OPTIONS } from './platforms';

export const GAME_TYPE_FIELD_NAME = 'type';
export const PARENT_GAME_FIELD_NAME = 'parentGameId';
export const PLATFORMS_FIELD_NAME = 'platforms';
export const PRICE_FIELD_NAME = 'purchasePrice';
/** Data pierwszego zakupu, a w grze pożyczonej od kogoś data pożyczenia */
export const PURCHASE_DATE_FIELD_NAME = 'purchaseDate';

const NOT_BORROWED: DynamicFieldCondition = { field: 'isBorrowedFrom', value: false };

/** Pola zakupu; GameFormComponent powtarza je dla każdej wybranej platformy (createPurchaseFields) */
export const PURCHASE_FIELDS: (DynamicFieldConfig & {
  showWhen: { conditions: DynamicFieldCondition[] };
})[] = [
  {
    name: PURCHASE_DATE_FIELD_NAME,
    type: 'date',
    label: 'Data zakupu',
    showWhen: {
      conditions: [NOT_BORROWED],
    },
  },
  {
    name: PRICE_FIELD_NAME,
    type: 'number',
    label: 'Cena zakupu',
    placeholder: '0,00',
    maxFractionDigits: 2,
    validators: [Validators.min(0)],
    showWhen: {
      conditions: [{ field: 'version', operator: 'NOT_EQUALS', value: 'subscription' }, NOT_BORROWED],
    },
  },
];

export const GAME_FORM_FIELDS: DynamicFieldConfig[] = [
  {
    name: GAME_TYPE_FIELD_NAME,
    type: 'select',
    label: 'Rodzaj',
    options: [
      { label: 'Gra', value: 'game' },
      { label: 'DLC', value: 'dlc' },
    ],
    validators: [Validators.required],
  },
  {
    // Opcje (lista gier) są uzupełniane dynamicznie w GameFormComponent
    name: PARENT_GAME_FIELD_NAME,
    type: 'select',
    label: 'Gra główna',
    placeholder: 'Wybierz grę, do której należy DLC',
    options: [],
    filter: true,
    showWhen: {
      field: GAME_TYPE_FIELD_NAME,
      value: 'dlc',
    },
  },
  {
    name: 'name',
    type: 'text',
    label: 'Nazwa',
    placeholder: 'Wprowadź nazwę',
    validators: [Validators.required, Validators.minLength(2)],
  },
  {
    name: 'genre',
    type: 'select',
    label: 'Gatunek',
    options: GENRE_OPTIONS,
    filter: true,
    validators: [Validators.required],
  },
  {
    name: PLATFORMS_FIELD_NAME,
    type: 'multiselect',
    label: 'Platformy',
    placeholder: 'Wybierz jedną lub kilka',
    options: PLATFORM_OPTIONS,
    validators: [Validators.required],
  },
  {
    // Data wydania na mojej platformie (np. portu, a nie oryginału); przy kilku platformach nadal jedna
    name: 'releaseDate',
    type: 'date',
    label: 'Data premiery na mojej platformie',
  },
  {
    name: 'coverImage',
    type: 'image',
    label: 'Okładka',
    placeholder: 'Wklej URL obrazka lub Base64',
  },
  {
    name: 'version',
    type: 'select',
    label: 'Wersja',
    options: [
      { label: 'Pudełko płyta', value: 'box_disc' },
      { label: 'Pudełko kartridź', value: 'box_cartridge' },
      { label: 'Pudełko - kod', value: 'box_code' },
      { label: 'Cyfrowa', value: 'digital' },
      { label: 'Abonament / Usługa', value: 'subscription' },
    ],
  },
  {
    name: 'digitalStore',
    type: 'select',
    label: 'Sklep cyfrowy',
    placeholder: 'Wybierz sklep',
    options: [
      { label: 'Steam', value: 'steam' },
      { label: 'Epic Games Store', value: 'epic' },
      { label: 'Nintendo Store', value: 'nintendo' },
      { label: 'PlayStation Store', value: 'playstation' },
      { label: 'Xbox Store', value: 'xbox' },
      { label: 'GOG', value: 'gog' },
      { label: 'Origin', value: 'origin' },
      { label: 'Ubisoft Connect', value: 'ubisoft' },
      { label: 'Battle.net', value: 'battlenet' },
      { label: 'Xbox Game Pass', value: 'xbox_game_pass' },
      { label: 'PlayStation Plus', value: 'ps_plus' },
      { label: 'Nintendo Switch Online', value: 'nintendo_switch_online' },
      { label: 'GeForce Now', value: 'geforce_now' },
      { label: 'EA Play', value: 'ea_play' },
      { label: 'Ubisoft+', value: 'ubisoft_plus' },
      { label: 'Apple Arcade', value: 'apple_arcade' },
      { label: 'Netflix Games', value: 'netflix' },
      { label: 'Amazon Luna', value: 'luna' },
      { label: 'Inny', value: 'other' },
    ],
    showWhen: {
      field: 'version',
      value: ['digital', 'subscription'],
    },
  },
  ...PURCHASE_FIELDS,
  {
    name: PURCHASE_DATE_FIELD_NAME,
    type: 'date',
    label: 'Data pożyczenia',
    showWhen: {
      field: 'isBorrowedFrom',
      value: true,
    },
  },
  {
    name: 'description',
    type: 'textarea',
    label: 'Opis',
  },

  {
    name: 'status',
    type: 'select',
    label: 'Status',
    options: [
      { label: 'Lista życzeń', value: 'wishlist' },
      { label: 'Zamówiony Preorder', value: 'preordered' },
      { label: 'Gotowa do grania', value: 'ready_to_play' },
      { label: 'W trakcie', value: 'in_progress' },
      { label: 'Ukończona', value: 'completed' },
      { label: 'Wstrzymana', value: 'on_hold' },
      { label: 'Nie ukończona', value: 'not_completed' },
    ],
  },
  {
    name: 'completionDate',
    type: 'date',
    label: 'Data ukończenia',
    // Brak statusu = dane sprzed statusów; wpisana data zostaje widoczna, żeby dało się ją usunąć
    showWhen: {
      logic: 'OR',
      conditions: [
        {
          field: 'status',
          value: 'completed',
        },
        {
          field: 'status',
          operator: 'EMPTY',
        },
        {
          field: 'completionDate',
          operator: 'NOT_EMPTY',
        },
      ],
    },
  },
  {
    name: 'playtime',
    type: 'number',
    label: 'Czas przejścia (godziny)',
    placeholder: '0',
    validators: [Validators.min(0)],
    showWhen: {
      logic: 'OR',
      conditions: [
        {
          field: 'status',
          value: 'completed',
        },
        {
          field: 'completionDate',
          operator: 'NOT_EMPTY',
        },
      ],
    },
  },
  {
    name: 'comment',
    type: 'textarea',
    label: 'Komentarz',
    placeholder: 'Dodaj komentarz do gry...',
  },
  {
    name: 'tags',
    type: 'tags',
    label: 'Tagi',
    placeholder: 'Wpisz tag i naciśnij Enter, Tab lub przecinek',
  },
  {
    name: 'rating',
    type: 'rating',
    label: 'Ocena',
    validators: [Validators.min(0), Validators.max(10)],
  },
  {
    name: 'isBorrowed',
    type: 'checkbox',
    label: 'Czy pożyczona komuś',
  },
  {
    name: 'borrowDate',
    type: 'date',
    label: 'Data pożyczenia',
    showWhen: {
      field: 'isBorrowed',
      value: true,
    },
  },
  {
    name: 'borrowedTo',
    type: 'text',
    label: 'Komu pożyczone',
    placeholder: 'Wprowadź imię lub nazwę',
    showWhen: {
      field: 'isBorrowed',
      value: true,
    },
  },
  {
    name: 'isBorrowedFrom',
    type: 'checkbox',
    label: 'Pożyczona od kogoś',
  },
  {
    name: 'borrowedFrom',
    type: 'text',
    label: 'Od kogo pożyczona',
    placeholder: 'Wprowadź imię lub nazwę',
    showWhen: {
      field: 'isBorrowedFrom',
      value: true,
    },
  },
];
