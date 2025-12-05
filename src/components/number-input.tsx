import React from 'react'
import { cn } from '../lib/utils'
import { LucideIcon } from 'lucide-react'

export interface NumberInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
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
