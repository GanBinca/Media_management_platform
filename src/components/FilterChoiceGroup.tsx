import type { FilterNavigationMode } from '../preferences/userPreferenceStorage';

export interface FilterChoiceOption<T extends string> {
  value: T;
  label: string;
}

interface FilterChoiceGroupProps<T extends string> {
  label: string;
  value: T;
  options: readonly FilterChoiceOption<T>[];
  mode: FilterNavigationMode;
  onChange: (value: T) => void;
  className?: string;
}

export function FilterChoiceGroup<T extends string>({
  label,
  value,
  options,
  mode,
  onChange,
  className = ''
}: FilterChoiceGroupProps<T>) {
  if (mode === 'chips') {
    return (
      <div className={`filter-chip-group ${className}`.trim()} aria-label={label}>
        <span className="filter-chip-label">{label}</span>
        <div className="filter-chip-list">
          {options.map((option) => (
            <button
              key={option.value}
              className={option.value === value ? 'filter-chip active' : 'filter-chip'}
              type="button"
              onClick={() => onChange(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <select className={className} value={value} onChange={(event) => onChange(event.target.value as T)} aria-label={label}>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
