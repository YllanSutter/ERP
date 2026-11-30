import * as React from 'react';
import { Button, type ButtonProps } from './button';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip';

type IconButtonProps = ButtonProps & {
  label: string;
};

const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ label, className, size = 'icon', variant = 'ghost', title: _title, ...props }, ref) => (
    <TooltipProvider delayDuration={500}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            ref={ref}
            type="button"
            aria-label={label}
            size={size}
            variant={variant}
            className={cn('shrink-0', className)}
            {...props}
          />
        </TooltipTrigger>
        <TooltipContent side="top" className="z-[550] max-w-xs text-center">
          {label}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  ),
);
IconButton.displayName = 'IconButton';

export { IconButton };
