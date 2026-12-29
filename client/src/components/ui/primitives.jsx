import React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import * as SelectPrimitive from '@radix-ui/react-select';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { Drawer as VaulDrawer } from 'vaul';
import { DayPicker } from 'react-day-picker';
import { Check, ChevronDown, X } from 'lucide-react';
import { cn } from '../../lib/utils.js';
import { useIsDesktop } from '../../hooks/useMediaQuery.js';

export function Card({ className, ...props }) {
  return <section className={cn('flat-panel rounded-2xl', className)} {...props} />;
}

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 disabled:pointer-events-none min-h-11 px-4 cursor-pointer whitespace-nowrap',
  {
    variants: {
      variant: {
        primary: 'bg-[#F2A61D] text-[var(--text)] hover:bg-[#DF9614]',
        secondary:
          'bg-[var(--surface-muted)] text-[var(--text)] border border-[var(--border)] hover:opacity-90',
        outline:
          'bg-transparent text-[var(--text)] border border-[var(--border)] hover:bg-[var(--surface-muted)]',
        ghost: 'bg-transparent text-[var(--text)] hover:bg-[var(--surface-muted)]',
        leaf: 'bg-[#2F9E74] text-[var(--text)] hover:bg-[#278A65]',
        danger: 'bg-[#D6455D] text-white hover:bg-[#BE3950]',
      },
      size: {
        default: 'min-h-11 px-4 py-2',
        sm: 'min-h-11 px-3 text-xs',
        lg: 'min-h-12 px-6 text-base',
        icon: 'h-11 w-11 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  },
);

export const Button = React.forwardRef(function Button(
  { className, variant, size, asChild = false, type = 'button', ...props },
  ref,
) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp
      ref={ref}
      type={asChild ? undefined : type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
});

export const Input = React.forwardRef(function Input({ className, ...props }, ref) {
  return (
    <input
      ref={ref}
      className={cn(
        'min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus-visible:outline-2 focus-visible:outline-offset-0 disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
});

export function Label({ className, ...props }) {
  return (
    <label
      className={cn('block text-sm font-medium text-[var(--text)] mb-1.5', className)}
      {...props}
    />
  );
}

export function Skeleton({ className }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-lg bg-[var(--surface-muted)]', className)}
    />
  );
}

export function Switch({ checked, onCheckedChange, disabled, id, 'aria-label': ariaLabel }) {
  return (
    <SwitchPrimitive.Root
      id={id}
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      aria-label={ariaLabel}
      className="group relative inline-flex min-h-11 min-w-12 shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
    >
      <span
        aria-hidden="true"
        className="flex h-7 w-12 items-center rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-1 transition-colors group-data-[state=checked]:bg-[#2F9E74]"
      >
        <SwitchPrimitive.Thumb className="block h-5 w-5 rounded-full bg-white transition-transform data-[state=checked]:translate-x-5" />
      </span>
    </SwitchPrimitive.Root>
  );
}

export function Select({
  id,
  value,
  onValueChange,
  options,
  placeholder = 'Select…',
  'aria-label': ariaLabel,
  className,
  disabled = false,
}) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectPrimitive.Trigger
        id={id}
        aria-label={ariaLabel}
        disabled={disabled}
        className={cn(
          'flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] focus-visible:outline-2 disabled:opacity-50 disabled:cursor-not-allowed',
          className,
        )}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon>
          <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          className="z-50 max-h-64 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 text-[var(--text)]"
        >
          <SelectPrimitive.Viewport>
            {options.map((opt) => (
              <SelectPrimitive.Item
                key={opt.value}
                value={opt.value}
                className="relative flex min-h-11 cursor-pointer select-none items-center rounded-md pl-8 pr-3 text-sm outline-none hover:bg-[var(--surface-muted)] data-[highlighted]:bg-[var(--surface-muted)]"
              >
                <span className="absolute left-2.5 flex h-4 w-4 items-center justify-center">
                  <SelectPrimitive.ItemIndicator>
                    <Check className="h-4 w-4 text-[var(--leaf-text)]" />
                  </SelectPrimitive.ItemIndicator>
                </span>
                <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

export const Tabs = TabsPrimitive.Root;
export function TabsList({ className, ...props }) {
  return (
    <TabsPrimitive.List
      className={cn(
        'inline-flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-1',
        className,
      )}
      {...props}
    />
  );
}
export function TabsTrigger({ className, ...props }) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        'inline-flex min-h-11 min-w-11 items-center justify-center rounded-md px-3 py-1.5 text-sm font-medium text-[var(--text-muted)] transition-colors data-[state=active]:bg-[var(--surface)] data-[state=active]:text-[var(--text)] cursor-pointer',
        className,
      )}
      {...props}
    />
  );
}
export const TabsContent = TabsPrimitive.Content;

export function Table({ className, ...props }) {
  return (
    <div className="w-full overflow-x-auto">
      <table className={cn('w-full border-collapse text-left text-sm', className)} {...props} />
    </div>
  );
}
export function Th({ className, ...props }) {
  return (
    <th
      className={cn(
        'border-b border-[var(--border)] px-3 py-3 text-xs font-semibold text-[var(--text-muted)]',
        className,
      )}
      {...props}
    />
  );
}
export function Td({ className, ...props }) {
  return <td className={cn('border-b border-[var(--border)] px-3 py-3', className)} {...props} />;
}

export function Dialog({ open, onOpenChange, title, description, children }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-[#0E1730]/55" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,500px)] max-h-[88vh] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-[var(--text)]">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <DialogPrimitive.Title className="font-display text-xl font-semibold">
                {title}
              </DialogPrimitive.Title>
              {description && (
                <DialogPrimitive.Description className="mt-1 text-sm text-[var(--text-muted)]">
                  {description}
                </DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close
              aria-label="Close"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--surface-muted)] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </DialogPrimitive.Close>
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export function Drawer({ open, onOpenChange, title, description, children }) {
  return (
    <VaulDrawer.Root open={open} onOpenChange={onOpenChange}>
      <VaulDrawer.Portal>
        <VaulDrawer.Overlay className="fixed inset-0 z-40 bg-[#0E1730]/55" />
        <VaulDrawer.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[90vh] flex-col rounded-t-2xl border-t border-[var(--border)] bg-[var(--surface)] text-[var(--text)]">
          <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-[var(--border)]" />
          <div className="overflow-y-auto px-5 pb-8 pt-4">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <VaulDrawer.Title className="font-display text-xl font-semibold">
                  {title}
                </VaulDrawer.Title>
                {description && (
                  <VaulDrawer.Description className="mt-1 text-sm text-[var(--text-muted)]">
                    {description}
                  </VaulDrawer.Description>
                )}
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--surface-muted)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {children}
          </div>
        </VaulDrawer.Content>
      </VaulDrawer.Portal>
    </VaulDrawer.Root>
  );
}

/**
 * Forms open in a bottom drawer on phones (<1024px) and a dialog on laptops (>=1024px).
 */
export function ResponsiveSheet(props) {
  const isDesktop = useIsDesktop();
  return isDesktop ? <Dialog {...props} /> : <Drawer {...props} />;
}

export function Calendar({ selected, onSelect, className }) {
  return (
    <div
      className={cn('rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3', className)}
    >
      <DayPicker mode="single" selected={selected} onSelect={onSelect} />
    </div>
  );
}
