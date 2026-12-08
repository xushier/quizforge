"use client";

import * as React from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

function pad(value: number) {
  return String(value).padStart(2, "0");
}

/** 将 Date 转为本地日期键 YYYY-MM-DD。 */
export function formatDateKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseDateKey(value?: string) {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ? null : date;
}

function splitDateTime(value?: string) {
  const [datePart = "", timePart = ""] = (value || "").split("T");
  return { datePart: parseDateKey(datePart) ? datePart : "", timePart: /^\d{2}:\d{2}/.test(timePart) ? timePart.slice(0, 5) : "" };
}

/** 轻量日历面板，样式与 shadcn/ui 日历一致。 */
function CalendarPanel({
  selected,
  onSelect,
}: {
  selected?: string;
  onSelect: (dateKey: string) => void;
}) {
  const initial = parseDateKey(selected) || new Date();
  const [view, setView] = React.useState(() => new Date(initial.getFullYear(), initial.getMonth(), 1));
  const todayKey = formatDateKey(new Date());

  const year = view.getFullYear();
  const month = view.getMonth();
  const firstDay = new Date(year, month, 1);
  // 周一作为每周第一天
  const offset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, month, 1 - offset);
  const days = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    return date;
  });

  return (
    <div className="select-none">
      <div className="mb-2 flex items-center justify-between">
        <Button
          type="button"
          variant="ghost"
          size="iconSm"
          aria-label="上个月"
          onClick={() => setView(new Date(year, month - 1, 1))}
        >
          <ChevronLeft />
        </Button>
        <span className="text-sm font-medium">
          {year} 年 {month + 1} 月
        </span>
        <Button
          type="button"
          variant="ghost"
          size="iconSm"
          aria-label="下个月"
          onClick={() => setView(new Date(year, month + 1, 1))}
        >
          <ChevronRight />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {WEEKDAYS.map((day) => (
          <span key={day} className="flex h-8 items-center justify-center text-[11px] text-muted-foreground">
            {day}
          </span>
        ))}
        {days.map((date) => {
          const key = formatDateKey(date);
          const isSelected = key === selected;
          const isToday = key === todayKey;
          const outside = date.getMonth() !== month;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-lg text-sm transition-colors duration-fast ease-standard motion-reduce:transition-none",
                isSelected
                  ? "bg-primary font-medium text-primary-foreground hover:bg-primary"
                  : "hover:bg-accent hover:text-accent-foreground",
                outside && !isSelected && "text-muted-foreground/45",
                isToday && !isSelected && "font-semibold text-primary"
              )}
            >
              {date.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** 日期时间选择器，输出格式为 YYYY-MM-DDTHH:mm。 */
export function DateTimePicker({
  value,
  onChange,
  placeholder = "选择日期时间",
  disabled,
  className,
  id,
}: {
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const parsed = splitDateTime(value);
  const todayKey = formatDateKey(new Date());
  const [draftDate, setDraftDate] = React.useState(parsed.datePart || todayKey);
  const [draftTime, setDraftTime] = React.useState(parsed.timePart || "09:00");

  const [hour, minute] = draftTime.split(":");

  function handleOpenChange(next: boolean) {
    if (next) {
      const current = splitDateTime(value);
      setDraftDate(current.datePart || formatDateKey(new Date()));
      setDraftTime(current.timePart || "09:00");
    }
    setOpen(next);
  }

  function setTimePart(part: "hour" | "minute", raw: string) {
    const number = Math.trunc(Number(raw) || 0);
    const nextHour = part === "hour" ? Math.max(0, Math.min(23, number)) : Number(hour || 0);
    const nextMinute = part === "minute" ? Math.max(0, Math.min(59, number)) : Number(minute || 0);
    setDraftTime(`${pad(nextHour)}:${pad(nextMinute)}`);
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          disabled={disabled}
          className={cn(
            "field-focus flex h-10 w-full items-center gap-2 rounded-lg border border-input bg-background px-3 py-2 text-left text-sm shadow-1 transition-colors duration-fast ease-standard disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none",
            !value && "text-muted-foreground",
            className
          )}
        >
          <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="truncate">{value ? value.replace("T", " ") : placeholder}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[18.5rem] p-3">
        <CalendarPanel selected={draftDate} onSelect={setDraftDate} />
        <div className="mt-3 flex items-center gap-2 border-t pt-3">
          <span className="text-xs text-muted-foreground">时间</span>
          <input
            type="number"
            min={0}
            max={23}
            value={hour}
            aria-label="小时"
            onChange={(event) => setTimePart("hour", event.target.value)}
            className="field-focus h-8 w-14 rounded-lg border border-input bg-background px-2 text-center text-sm"
          />
          <span className="text-sm text-muted-foreground">:</span>
          <input
            type="number"
            min={0}
            max={59}
            value={minute}
            aria-label="分钟"
            onChange={(event) => setTimePart("minute", event.target.value)}
            className="field-focus h-8 w-14 rounded-lg border border-input bg-background px-2 text-center text-sm"
          />
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onChange("");
              setOpen(false);
            }}
          >
            清除
          </Button>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onChange(`${draftDate}T${draftTime}`);
                setOpen(false);
              }}
            >
              确定
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
