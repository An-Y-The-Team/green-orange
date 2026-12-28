import { Button } from "@yan/ui/components/button";
import { DateInput } from "@yan/ui/components/date-input/date-input";

import { DayChoice } from "../../../../../dispatch/enums";

const DAYS = [
  { value: DayChoice.TODAY, label: "Hôm nay" },
  { value: DayChoice.TOMORROW, label: "Ngày mai" },
  { value: DayChoice.OTHER, label: "Ngày khác" },
];
const LENGTHS = [
  { value: false, label: "Chỉ ngày này" },
  { value: true, label: "Đến khi xong" },
];

function Chips<T>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-2">
      {options.map((option) => (
        <Button
          key={option.label}
          variant={option.value === value ? "default" : "outline"}
          aria-pressed={option.value === value}
          className="h-11 flex-1"
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}

export function DayPicker({
  day,
  onDayChange,
  otherDate,
  onOtherDateChange,
  untilDone,
  onUntilDoneChange,
}: {
  day: DayChoice;
  onDayChange: (day: DayChoice) => void;
  otherDate: string;
  onOtherDateChange: (iso: string) => void;
  untilDone: boolean;
  onUntilDoneChange: (untilDone: boolean) => void;
}) {
  return (
    <div className="space-y-3">
      <Chips
        label="Ngày làm"
        options={DAYS}
        value={day}
        onChange={onDayChange}
      />
      {day === DayChoice.OTHER ? (
        <DateInput
          aria-label="Chọn ngày làm"
          value={otherDate}
          onChange={onOtherDateChange}
        />
      ) : null}
      <Chips
        label="Làm bao lâu"
        options={LENGTHS}
        value={untilDone}
        onChange={onUntilDoneChange}
      />
    </div>
  );
}
