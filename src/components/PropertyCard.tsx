import { useState } from 'react';
import { Building2, Heart } from 'lucide-react';
import { formatInrCompact, humanizeLabel } from '../lib/format.ts';
import type { PropertySummary } from '../types.ts';

interface PropertyCardProps {
  property: PropertySummary;
  onSelect: (id: number) => void;
  onToggleShortlist?: (id: number) => void;
}

export function PropertyCard({ property, onSelect, onToggleShortlist }: PropertyCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = property.images?.[0]?.url ?? property.imageUrl ?? null;

  return (
    <article
      className="group flex flex-col bg-white border border-[#E5E0D5] rounded-xl overflow-hidden transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer"
      onClick={() => onSelect(property.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(property.id);
        }
      }}
    >
      <div className="relative aspect-[4/3] w-full bg-[#F2EFE9] overflow-hidden">
        {src && !imgFailed ? (
          <img
            src={src}
            alt={property.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#5A5A60] bg-gradient-to-br from-[#F2EFE9] to-[#E5E0D5]/60">
            <Building2 className="w-8 h-8 opacity-60" strokeWidth={1.5} />
            <span className="text-xs font-medium px-4 text-center line-clamp-1">{property.title}</span>
          </div>
        )}

        {onToggleShortlist && (
          <button
            type="button"
            aria-label={property.isShortlisted ? 'Remove from shortlist' : 'Save to shortlist'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleShortlist(property.id);
            }}
            className="absolute top-3 right-3 min-w-[40px] min-h-[40px] rounded-full bg-white/95 text-[#1A1A1D] flex items-center justify-center border border-[#E5E0D5] transition-colors hover:bg-[#F7B731]"
          >
            <Heart
              className="w-4 h-4"
              fill={property.isShortlisted ? '#1A1A1D' : 'none'}
              strokeWidth={1.75}
            />
          </button>
        )}
      </div>

      <div className="p-4 flex flex-col gap-1.5 flex-1">
        <div className="flex items-center gap-1.5 text-xs text-[#5A5A60] truncate">
          <span className="font-medium text-[#1A1A1D]">{humanizeLabel(property.intent)}</span>
          <span aria-hidden="true">·</span>
          <span>{property.city}</span>
          {property.isSample && (
            <>
              <span aria-hidden="true">·</span>
              <span>Sample</span>
            </>
          )}
          {property.isVerified && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#166534] font-medium">Verified</span>
            </>
          )}
        </div>

        <h3 className="text-[15px] font-semibold text-[#1A1A1D] leading-snug line-clamp-1">
          {property.title}
        </h3>

        <p className="text-xs text-[#5A5A60] truncate">
          {property.locality}
          {property.bhk ? ` · ${property.bhk} BHK` : ''}
          {` · ${property.areaSqft.toLocaleString('en-IN')} sq.ft`}
        </p>

        <div className="mt-auto pt-3 border-t border-[#E5E0D5]/70 flex items-baseline justify-between gap-2">
          <span className="font-mono tabular-nums text-[15px] font-semibold text-[#1A1A1D]">
            {formatInrCompact(property.priceInr, property.intent)}
          </span>
          <span className="text-xs text-[#5A5A60] whitespace-nowrap shrink-0">
            {humanizeLabel(property.furnishing)}
          </span>
        </div>
      </div>
    </article>
  );
}
