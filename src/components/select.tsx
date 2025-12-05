import React from 'react'
import { cn } from '../lib/utils'
import { LucideIcon } from 'lucide-react'

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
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
