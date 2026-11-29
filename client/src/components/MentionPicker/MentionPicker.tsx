import { useState, useEffect, useRef, useCallback } from 'react';
import { SearchIcon, X } from 'lucide-react';
import { useDebounce } from '@/hooks/useDebounce';
import { Input } from '@/components/ui/input';

export interface UserResult {
  open_id: string;
  name: string;
}

interface MentionPickerProps {
  value: string;
  onChange: (user: UserResult | null) => void;
  placeholder?: string;
}

export function MentionPicker({ value, onChange, placeholder = '输入 @ 搜索用户' }: MentionPickerProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserResult[]>([]);
  const [open, setOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const debouncedQuery = useDebounce(query, 300);

  useEffect(() => {
    if (debouncedQuery.length >= 1) {
      fetch(`/api/contact/users/search?q=${encodeURIComponent(debouncedQuery)}`)
        .then(r => r.json())
        .then(data => {
          setResults(Array.isArray(data) ? data : []);
          setSelectedIndex(0);
        })
        .catch(() => setResults([]));
    } else {
      setResults([]);
    }
  }, [debouncedQuery]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (!open || results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(i => (i + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(i => (i - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (results[selectedIndex]) {
        onChange(results[selectedIndex]);
        setQuery('');
        setOpen(false);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }, [open, results, selectedIndex, onChange]);

  const handleClear = () => {
    onChange(null);
    setQuery('');
  };

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative">
        <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <Input
          value={query}
          onChange={e => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="pl-9 h-10"
        />
        {value && (
          <button
            onClick={handleClear}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      {open && results.length > 0 && (
        <div className="absolute z-50 mt-1 w-full bg-popover border rounded-md shadow-md max-h-60 overflow-y-auto">
          {results.map((user, i) => (
            <button
              key={user.open_id}
              className={`w-full text-left px-3 py-2 text-sm hover:bg-accent flex items-center gap-2 ${i === selectedIndex ? 'bg-accent' : ''}`}
              onMouseDown={e => {
                e.preventDefault();
                onChange(user);
                setQuery('');
                setOpen(false);
              }}
            >
              <span className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold">
                {user.name?.[0] || '?'}
              </span>
              <span>{user.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
