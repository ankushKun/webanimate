import React from 'react'
import { cn } from '../lib/utils'
import { LucideIcon } from 'lucide-react'

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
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
