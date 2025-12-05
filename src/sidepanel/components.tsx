import React from 'react'
import { cn } from '../lib/utils'
import { LucideIcon } from 'lucide-react'

// --- Icon Button ---
interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    icon: LucideIcon
    active?: boolean
    variant?: 'default' | 'danger' | 'ghost'
    size?: 'sm' | 'md' | 'lg'
    tooltip?: string
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
    ({ className, icon: Icon, active, variant = 'default', size = 'md', tooltip, ...props }, ref) => {
        const sizeClasses = {
            sm: 'w-7 h-7 p-1.5',
            md: 'w-9 h-9 p-2',
            lg: 'w-11 h-11 p-2.5'
        }

        const variantClasses = {
            default: active
                ? 'bg-primary text-primary-foreground shadow-[0_0_15px_rgba(var(--primary),0.4)]'
                : 'bg-transparent text-muted-foreground hover:text-foreground hover:bg-accent',
            danger: active
                ? 'bg-red-500/20 text-red-500 shadow-[0_0_15px_rgba(239,68,68,0.2)]'
                : 'bg-transparent text-muted-foreground hover:text-red-500 hover:bg-red-500/10',
            ghost: 'bg-transparent text-muted-foreground hover:text-foreground hover:bg-accent'
        }

        return (
            <button
                ref={ref}
                className={cn(
                    'group relative flex items-center justify-center rounded-xl transition-all duration-200 ease-out',
                    sizeClasses[size],
                    variantClasses[variant],
                    className
                )}
                title={tooltip}
                {...props}
            >
                <Icon
                    className={cn(
                        'transition-transform duration-200',
                        active ? 'scale-110' : 'group-hover:scale-110'
                    )}
                    strokeWidth={2}
                />
            </button>
        )
    }
)
IconButton.displayName = 'IconButton'

// --- Label ---
// --- Label ---
export const Label = ({ children, className, icon: Icon }: { children: React.ReactNode, className?: string, icon?: LucideIcon }) => (
    <div className={cn("flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70 mb-1.5", className)}>
        {Icon && <Icon size={12} strokeWidth={2.5} />}
        {children}
    </div>
)

// --- Input Group ---
export const InputGroup = ({ children, className }: { children: React.ReactNode, className?: string }) => (
    <div className={cn("flex items-center gap-2 bg-secondary/30 p-1 rounded-lg border border-border/50", className)}>
        {children}
    </div>
)

// --- Number Input ---
interface NumberInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
    icon?: LucideIcon
    label?: string
}

export const NumberInput = React.forwardRef<HTMLInputElement, NumberInputProps>(
    ({ className, icon: Icon, label, ...props }, ref) => {
        return (
            <div className="relative flex-1 min-w-[60px] group">
                {Icon && (
                    <div className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground/50 group-focus-within:text-primary/70 transition-colors pointer-events-none">
                        <Icon size={12} strokeWidth={2.5} />
                    </div>
                )}
                <input
                    ref={ref}
                    type="number"
                    className={cn(
                        "w-full bg-background/50 h-8 rounded-md border border-transparent",
                        "text-xs font-medium text-center transition-all duration-200",
                        "focus:bg-background focus:border-primary/30 focus:outline-none focus:ring-2 focus:ring-primary/10",
                        "hover:bg-background/80",
                        Icon ? "pl-6 pr-2" : "px-2",
                        className
                    )}
                    {...props}
                />
                {label && (
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground/40 pointer-events-none">
                        {label}
                    </span>
                )}
            </div>
        )
    }
)
NumberInput.displayName = 'NumberInput'

// --- Select ---
interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
    icon?: LucideIcon
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
    ({ className, icon: Icon, children, ...props }, ref) => {
        return (
            <div className="relative flex-1 group">
                {Icon && (
                    <div className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground/50 group-focus-within:text-primary/70 transition-colors pointer-events-none">
                        <Icon size={12} strokeWidth={2.5} />
                    </div>
                )}
                <select
                    ref={ref}
                    className={cn(
                        "w-full appearance-none bg-background/50 h-8 rounded-md border border-transparent",
                        "text-xs font-medium transition-all duration-200",
                        "focus:bg-background focus:border-primary/30 focus:outline-none focus:ring-2 focus:ring-primary/10",
                        "hover:bg-background/80",
                        Icon ? "pl-7 pr-8" : "pl-2 pr-8",
                        className
                    )}
                    {...props}
                >
                    {children}
                </select>
                <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-muted-foreground/40">
                    <svg width="10" height="6" viewBox="0 0 10 6" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M1 1L5 5L9 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                </div>
            </div>
        )
    }
)
Select.displayName = 'Select'

// --- Card ---
export const Card = ({ children, className, title, action }: { children: React.ReactNode, className?: string, title?: string, action?: React.ReactNode }) => (
    <div className={cn("bg-card/40 backdrop-blur-sm border border-border/50 rounded-xl overflow-hidden", className)}>
        {(title || action) && (
            <div className="px-3 py-2 border-b border-border/30 flex items-center justify-between bg-muted/20">
                {title && <h3 className="text-xs font-semibold text-foreground/80">{title}</h3>}
                {action && <div>{action}</div>}
            </div>
        )}
        <div className="p-3">
            {children}
        </div>
    </div>
)
