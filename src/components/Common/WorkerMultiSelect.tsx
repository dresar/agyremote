import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Search, Check, Users } from 'lucide-react';
import { fetchWorkers } from '../../services/api.ts';

interface WorkerMultiSelectProps {
  selectedWorkers: string[];
  onChange: (workers: string[]) => void;
  allWorkers?: string[];
  className?: string;
  placeholder?: string;
}

export const WorkerMultiSelect: React.FC<WorkerMultiSelectProps> = ({
  selectedWorkers,
  onChange,
  allWorkers: propWorkers,
  className = '',
  placeholder = 'Worker'
}) => {
  const [internalWorkers, setInternalWorkers] = useState<string[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (propWorkers && propWorkers.length > 0) {
      setInternalWorkers(propWorkers);
    } else {
      fetchWorkers()
        .then((data) => {
          if (data && data.length > 0) {
            setInternalWorkers(data.map((w) => w.id));
          }
        })
        .catch(() => {});
    }
  }, [propWorkers]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const activeWorkers = (propWorkers && propWorkers.length > 0) ? propWorkers : internalWorkers;

  const filteredWorkers = activeWorkers.filter((w) =>
    w.toLowerCase().includes(search.toLowerCase())
  );

  const isAllSelected = activeWorkers.length > 0 && selectedWorkers.length === activeWorkers.length;

  const handleToggleWorker = (workerId: string) => {
    if (selectedWorkers.includes(workerId)) {
      onChange(selectedWorkers.filter((id) => id !== workerId));
    } else {
      onChange([...selectedWorkers, workerId]);
    }
  };

  const handleSelectAll = () => {
    onChange([...activeWorkers]);
  };

  const handleClearAll = () => {
    onChange([]);
  };

  const getTriggerText = () => {
    if (selectedWorkers.length === 0) return placeholder;
    if (isAllSelected) return `Semua (${activeWorkers.length})`;
    if (selectedWorkers.length === 1) return selectedWorkers[0].toUpperCase();
    return `${selectedWorkers.length} dipilih`;
  };

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#12131b] border border-[#232535] hover:border-[#34374c] text-xs font-mono text-zinc-200 flex items-center justify-between gap-2 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 truncate">
          <Users className="w-4 h-4 text-blue-400 shrink-0" />
          <span className="truncate">{getTriggerText()}</span>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl bg-[#161722] border border-[#2c2f42] shadow-2xl p-2.5 space-y-2 max-w-full">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari..."
              className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[#0e0f17] border border-[#232535] text-xs font-mono text-zinc-200 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono px-1">
            <button
              type="button"
              onClick={handleSelectAll}
              className="text-blue-400 hover:text-blue-300 cursor-pointer"
            >
              Semua
            </button>
            <button
              type="button"
              onClick={handleClearAll}
              className="text-zinc-500 hover:text-zinc-400 cursor-pointer"
            >
              Reset
            </button>
          </div>

          <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
            {filteredWorkers.map((w) => {
              const checked = selectedWorkers.includes(w);
              return (
                <button
                  key={w}
                  type="button"
                  onClick={() => handleToggleWorker(w)}
                  className={`w-full min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-mono flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    checked
                      ? 'bg-blue-600/20 text-blue-200 border border-blue-500/30'
                      : 'hover:bg-[#1f212f] text-zinc-300'
                  }`}
                >
                  <span className="font-semibold uppercase">{w}</span>
                  <div
                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                      checked
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'border-zinc-700 bg-zinc-900'
                    }`}
                  >
                    {checked && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                </button>
              );
            })}
            {filteredWorkers.length === 0 && (
              <div className="py-2 text-center text-xs font-mono text-zinc-500">
                Kosong
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
