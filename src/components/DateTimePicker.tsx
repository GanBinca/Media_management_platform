import { CalendarDays, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

interface DateTimePickerProps {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
}

const weekLabels = ['一', '二', '三', '四', '五', '六', '日'];

export function DateTimePicker({ value, onChange, required = false, disabled = false }: DateTimePickerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const parsedValue = useMemo(() => parseDateTimeValue(value), [value]);
  const [isOpen, setIsOpen] = useState(false);
  const [displayMonth, setDisplayMonth] = useState(() => startOfMonth(parsedValue ?? new Date()));

  useEffect(() => {
    if (parsedValue) setDisplayMonth(startOfMonth(parsedValue));
  }, [parsedValue]);

  useEffect(() => {
    if (!isOpen) return;

    const closeOnOutside = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  const selectedDateKey = parsedValue ? localDateKey(parsedValue) : '';
  const days = useMemo(() => buildCalendarDays(displayMonth), [displayMonth]);
  const hour = parsedValue ? String(parsedValue.getHours()).padStart(2, '0') : '10';
  const minute = parsedValue ? String(parsedValue.getMinutes()).padStart(2, '0') : '00';

  const commitDate = (date: Date) => {
    const next = new Date(date);
    next.setHours(Number(hour), Number(minute), 0, 0);
    onChange(toLocalDateTimeValue(next));
  };

  const commitTime = (nextHour: string, nextMinute: string) => {
    const next = parsedValue ? new Date(parsedValue) : new Date(displayMonth);
    if (!parsedValue) next.setDate(1);
    next.setHours(Number(nextHour), Number(nextMinute), 0, 0);
    onChange(toLocalDateTimeValue(next));
  };

  const chooseToday = () => {
    const today = new Date();
    today.setHours(Number(hour), Number(minute), 0, 0);
    setDisplayMonth(startOfMonth(today));
    onChange(toLocalDateTimeValue(today));
  };

  const moveMonth = (offset: number) => {
    setDisplayMonth((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1));
  };

  return (
    <div className="date-time-picker" ref={rootRef}>
      <div className="date-time-control">
        <input
          value={parsedValue ? formatDisplayDateTime(parsedValue) : ''}
          placeholder="选择日期和时间"
          readOnly
          required={required}
          disabled={disabled}
          onFocus={() => setIsOpen(true)}
          onClick={() => setIsOpen(true)}
        />
        {value && !required && !disabled ? (
          <button className="date-time-icon-button" type="button" onClick={() => onChange('')} aria-label="清空日期时间">
            <X size={16} />
          </button>
        ) : null}
        <button
          className="date-time-icon-button"
          type="button"
          disabled={disabled}
          onClick={() => setIsOpen((current) => !current)}
          aria-label="选择日期时间"
        >
          <CalendarDays size={17} />
        </button>
      </div>

      {isOpen ? (
        <div className="date-time-popover">
          <div className="date-time-popover-head">
            <button type="button" onClick={() => moveMonth(-1)} aria-label="上个月">
              <ChevronLeft size={16} />
            </button>
            <strong>{formatMonth(displayMonth)}</strong>
            <button type="button" onClick={() => moveMonth(1)} aria-label="下个月">
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="date-time-week-grid">
            {weekLabels.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>

          <div className="date-time-day-grid">
            {days.map((day) => {
              const key = localDateKey(day.date);
              return (
                <button
                  key={key}
                  className={[
                    'date-time-day',
                    day.isCurrentMonth ? '' : 'date-time-day-muted',
                    key === selectedDateKey ? 'date-time-day-selected' : '',
                    key === localDateKey(new Date()) ? 'date-time-day-today' : ''
                  ].filter(Boolean).join(' ')}
                  type="button"
                  onClick={() => commitDate(day.date)}
                >
                  {day.date.getDate()}
                </button>
              );
            })}
          </div>

          <div className="date-time-time-row">
            <Clock size={15} />
            <select value={hour} onChange={(event) => commitTime(event.target.value, minute)} aria-label="小时">
              {buildNumberOptions(24).map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <span>:</span>
            <select value={minute} onChange={(event) => commitTime(hour, event.target.value)} aria-label="分钟">
              {buildNumberOptions(60).map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="date-time-actions">
            <button className="secondary-button" type="button" onClick={chooseToday}>
              今天
            </button>
            <button className="primary-button" type="button" onClick={() => setIsOpen(false)}>
              完成
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function parseDateTimeValue(value: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function buildCalendarDays(month: Date) {
  const firstDay = startOfMonth(month);
  const mondayOffset = (firstDay.getDay() + 6) % 7;
  const start = new Date(firstDay);
  start.setDate(firstDay.getDate() - mondayOffset);

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return {
      date,
      isCurrentMonth: date.getMonth() === month.getMonth()
    };
  });
}

function buildNumberOptions(total: number) {
  return Array.from({ length: total }, (_, index) => String(index).padStart(2, '0'));
}

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toLocalDateTimeValue(date: Date) {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${localDateKey(date)}T${hours}:${minutes}`;
}

function formatDisplayDateTime(date: Date) {
  return `${localDateKey(date)} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function formatMonth(date: Date) {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'long'
  }).format(date);
}
