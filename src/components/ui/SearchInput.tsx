'use client';

import { forwardRef } from 'react';
import { cn } from '@/lib/utils';
import { Search } from 'lucide-react';

interface SearchInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  shortcutHint?: string;
}

const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(
  ({ className, shortcutHint = '⌘K', ...props }, ref) => {
    return (
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          ref={ref}
          type="text"
          className={cn(
            'h-9 w-full rounded-lg border border-border bg-muted/50 pl-9 pr-12 text-sm',
            'placeholder:text-muted-foreground',
            'focus:outline-none focus:ring-2 focus:ring-accent/50 focus:border-accent focus:bg-card',
            'transition-all duration-200',
            className
          )}
          placeholder="Search..."
          {...props}
        />
        {shortcutHint && (
          <kbd className="absolute right-2 top-1/2 -translate-y-1/2 hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono text-muted-foreground bg-background border border-border">
            {shortcutHint}
          </kbd>
        )}
      </div>
    );
  }
);

SearchInput.displayName = 'SearchInput';
export { SearchInput };
