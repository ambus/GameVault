import { ValidatorFn } from '@angular/forms';

export type FieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'select'
  | 'multiselect'
  | 'rating'
  | 'checkbox'
  | 'image'
  | 'tags';

export interface DynamicFieldOption {
  label: string;
  value: unknown;
}
export interface DynamicFieldCondition {
  field: string;
  value?: boolean | string | number | (boolean | string | number)[];
  /** `CONTAINS`: pole z listą wartości (multiselect, tags) zawiera `value` */
  operator?: 'EQUALS' | 'NOT_EQUALS' | 'NOT_EMPTY' | 'EMPTY' | 'CONTAINS';
}

export type DynamicFieldShowWhen =
  | DynamicFieldCondition
  | DynamicFieldCondition[]
  | {
      conditions: DynamicFieldCondition[];
      logic?: 'AND' | 'OR';
    };

export interface DynamicFieldConfig {
  name: string;
  type: FieldType;
  label: string;
  placeholder?: string;
  options?: DynamicFieldOption[];
  filter?: boolean; // Wyszukiwarka w polu select
  validators?: ValidatorFn[];
  min?: number;
  max?: number;
  /** Ile miejsc po przecinku można wpisać w polu liczbowym; domyślnie żadnego */
  maxFractionDigits?: number;
  showWhen?: DynamicFieldShowWhen;
}
