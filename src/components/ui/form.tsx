"use client";

import * as React from "react";
import * as LabelPrimitive from "@radix-ui/react-label";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Select as SelectRoot,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      className={cn(
        "field-focus flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm shadow-1 transition-colors duration-fast ease-standard motion-reduce:transition-none file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      ref={ref}
      {...props}
    />
  )
);
Input.displayName = "Input";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      className={cn(
        "field-focus flex min-h-[80px] w-full rounded-xl border border-input bg-background px-3 py-2 text-sm shadow-1 transition-colors duration-fast ease-standard motion-reduce:transition-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      ref={ref}
      {...props}
    />
  )
);
Textarea.displayName = "Textarea";

const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root>
>(({ className, ...props }, ref) => (
  <LabelPrimitive.Root
    ref={ref}
    className={cn("text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70", className)}
    {...props}
  />
));
Label.displayName = "Label";

const EMPTY_OPTION_VALUE = "__empty__";

interface SelectOption {
  value: string;
  label: React.ReactNode;
  textValue: string;
  disabled?: boolean;
}

/** 递归收集原生 <option>，兼容旧版下拉写法。 */
function collectOptions(children: React.ReactNode): SelectOption[] {
  const options: SelectOption[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === "option") {
      const props = child.props as React.OptionHTMLAttributes<HTMLOptionElement>;
      const label = props.children;
      const textValue =
        typeof label === "string" || typeof label === "number" ? String(label) : String(props.value ?? "");
      options.push({
        value: props.value === undefined ? textValue : String(props.value),
        label,
        textValue,
        disabled: props.disabled,
      });
    } else if (child.type === React.Fragment) {
      options.push(...collectOptions((child.props as { children?: React.ReactNode }).children));
    }
  });
  return options;
}

/**
 * 兼容旧写法的下拉选择：仍以 <option> 作为子节点，内部渲染为 Radix Select，
 * 从而获得与 shadcn/ui 一致的外观和交互。
 */
const Select = React.forwardRef<
  HTMLButtonElement,
  {
    className?: string;
    children?: React.ReactNode;
    value?: string;
    defaultValue?: string;
    onChange?: React.ChangeEventHandler<HTMLSelectElement>;
    disabled?: boolean;
    placeholder?: string;
    id?: string;
  }
>(({ className, children, value, defaultValue, onChange, disabled, placeholder = "请选择", id }, ref) => {
  const options = React.useMemo(() => collectOptions(children), [children]);
  const hasEmptyOption = options.some((option) => option.value === "");
  const toInternal = (input?: string) => (input === undefined ? undefined : input === "" ? EMPTY_OPTION_VALUE : input);
  const fromInternal = (input: string) => (input === EMPTY_OPTION_VALUE ? "" : input);

  return (
    <SelectRoot
      value={toInternal(value)}
      defaultValue={toInternal(defaultValue)}
      disabled={disabled}
      onValueChange={(next) => {
        const event = { target: { value: fromInternal(next) } } as unknown as React.ChangeEvent<HTMLSelectElement>;
        onChange?.(event);
      }}
    >
      <SelectTrigger ref={ref} id={id} className={className}>
        <SelectValue placeholder={hasEmptyOption ? undefined : placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option, index) => (
          <SelectItem
            key={`${option.value}-${index}`}
            value={option.value === "" ? EMPTY_OPTION_VALUE : option.value}
            textValue={option.textValue}
            disabled={option.disabled}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </SelectRoot>
  );
});
Select.displayName = "Select";

const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>
>(({ className, ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    className={cn(
      "peer h-4 w-4 shrink-0 rounded-md border border-input bg-background shadow-1 transition-[background-color,border-color,color] duration-fast ease-standard hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground motion-reduce:transition-none",
      className
    )}
    {...props}
  >
    <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
      <Check className="h-3.5 w-3.5" />
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
));
Checkbox.displayName = "Checkbox";

const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitive.Root
    className={cn(
      "peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-fast ease-standard focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input motion-reduce:transition-none",
      className
    )}
    {...props}
    ref={ref}
  >
    <SwitchPrimitive.Thumb
      className={cn(
        "pointer-events-none block h-5 w-5 rounded-full bg-background shadow-1 ring-0 transition-transform duration-fast ease-standard data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0 motion-reduce:transition-none"
      )}
    />
  </SwitchPrimitive.Root>
));
Switch.displayName = "Switch";

export { Input, Textarea, Label, Select, Checkbox, Switch };
