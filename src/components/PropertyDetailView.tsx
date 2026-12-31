import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Heart,
  Lock,
  MessageCircle,
  Phone,
  PlayCircle,
  Star,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatInr, formatInrCompact, humanizeLabel, safeUrl } from '../lib/format.ts';
import { PropertyMap } from './PropertyMap.tsx';
import type { PropertyDetail, UserProfile } from '../types.ts';

interface PropertyDetailViewProps {
  propertyId: number;
  user: UserProfile | null;
  onBack: () => void;
  onRequireSignIn: () => void;
  onNavigatePlans: () => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function PropertyDetailView({
  propertyId,
  user,
  onBack,
  onRequireSignIn,
  onNavigatePlans,
  onToast,
}: PropertyDetailViewProps) {
  const [property, setProperty] = useState<PropertyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [unlocking, setUnlocking] = useState(false);

  // Enquiry state
  const [enqName, setEnqName] = useState(user?.fullName ?? '');
  const [enqEmail, setEnqEmail] = useState(user?.email ?? '');
  const [enqPhone, setEnqPhone] = useState(user?.phone ?? '');
  const [enqMessage, setEnqMessage] = useState('I would like to schedule a visit and discuss terms.');
  const [enqBusy, setEnqBusy] = useState(false);

  // Review state
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);

  useEffect(() => {
    setEnqName(user?.fullName ?? '');
    setEnqEmail(user?.email ?? '');
    setEnqPhone(user?.phone ?? '');
  }, [user]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const resp = await authFetch(`/api/properties/${propertyId}`);
        const data = (await resp.json()) as { property?: PropertyDetail; error?: string };
        if (!resp.ok || !data.property) throw new Error(data.error || 'Property not found.');
        if (active) {
          setProperty(data.property);
          setActiveImageIdx(0);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load property.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [propertyId, user?.id]);

  const handleToggleShortlist = async () => {
    if (!user) {
      onRequireSignIn();
      return;
    }
    try {
      const resp = await authFetch(`/api/properties/${propertyId}/shortlist`, { method: 'POST' });
      if (!resp.ok) throw new Error('Unable to update shortlist.');
      const data = (await resp.json()) as { shortlisted: boolean };
      setProperty((prev) => (prev ? { ...prev, isShortlisted: data.shortlisted } : prev));
      onToast(data.shortlisted ? 'Saved to your shortlist.' : 'Removed from shortlist.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Shortlist error.', 'error');
    }
  };

  const handleUnlockContact = async () => {
    if (!user) {
      onRequireSignIn();
      return;
    }
    setUnlocking(true);
    try {
      const resp = await authFetch(`/api/properties/${propertyId}/unlock`, { method: 'POST' });
      const data = (await resp.json()) as {
        contact?: PropertyDetail['ownerContact'];
        error?: string;
        code?: string;
        alreadyUnlocked?: boolean;
      };
      if (!resp.ok) {
        onToast(data.error || 'Subscription required to unlock owner contact.', 'error');
        if (data.code === 'NO_ACTIVE_PLAN' || data.code === 'PLAN_INELIGIBLE') {
          onNavigatePlans();
        }
        return;
      }
      setProperty((prev) =>
        prev ? { ...prev, isContactUnlocked: true, ownerContact: data.contact ?? null } : prev,
      );
      onToast(
        data.alreadyUnlocked
          ? 'Owner contact is already unlocked for your account.'
          : 'Direct owner contact unlocked.',
        'success',
      );
    } catch {
      onToast('Could not unlock contact right now.', 'error');
    } finally {
      setUnlocking(false);
    }
  };

  const handleEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnqBusy(true);
    try {
      const resp = await authFetch(`/api/properties/${propertyId}/enquiries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: enqName,
          email: enqEmail,
          phone: enqPhone,
          channel: 'web',
          message: enqMessage,
        }),
      });
      const data = (await resp.json()) as { error?: string };
      if (!resp.ok) throw new Error(data.error || 'Enquiry failed.');
      onToast('Enquiry sent. The FreeProperty.in desk has logged your request.', 'success');
      setEnqMessage('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to send enquiry.', 'error');
    } finally {
      setEnqBusy(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireSignIn();
      return;
    }
    setReviewBusy(true);
    try {
      const resp = await authFetch(`/api/properties/${propertyId}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: reviewRating, comment: reviewComment }),
      });
      const data = (await resp.json()) as {
        review?: PropertyDetail['reviews'][number];
        error?: string;
      };
      if (!resp.ok || !data.review) throw new Error(data.error || 'Review submission failed.');
      setProperty((prev) =>
        prev ? { ...prev, reviews: [data.review!, ...prev.reviews] } : prev,
      );
      setReviewComment('');
      onToast('Review published.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to submit review.', 'error');
    } finally {
      setReviewBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        <div className="h-6 w-28 bg-[#F2EFE9] rounded animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 h-96 bg-[#F2EFE9] rounded-xl animate-pulse" />
          <div className="lg:col-span-4 h-96 bg-[#F2EFE9] rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !property) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-lg font-semibold text-[#1A1A1D]">{error || 'Property not found.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="px-5 py-2.5 rounded-lg bg-[#1A1A1D] text-white text-sm font-medium"
        >
          Back to Search
        </button>
      </div>
    );
  }

  const media = property.media ?? [];
  const mainImg = media[activeImageIdx]?.url ?? null;
  const cleanVideoUrl = safeUrl(property.videoUrl);
  const waHref = property.ownerContact?.whatsapp
    ? `https://wa.me/${property.ownerContact.whatsapp.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
        `Hello, I saw "${property.title}" on FreeProperty.in and would like to discuss details.`,
      )}`
    : null;

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20">
      <button
        type="button"
        onClick={onBack}
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-[#5A5A60] hover:text-[#1A1A1D] min-h-[40px]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to listings</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Main Content */}
        <div className="lg:col-span-8 space-y-8 min-w-0">
          {/* Gallery */}
          <div className="space-y-3">
            <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-[#F2EFE9] border border-[#E5E0D5]">
              {mainImg ? (
                <img
                  src={mainImg}
                  alt={property.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#5A5A60]">
                  <Building2 className="w-10 h-10 opacity-50" />
                </div>
              )}
            </div>
            {media.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {media.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`w-24 h-16 rounded-lg overflow-hidden shrink-0 border-2 transition-colors ${
                      activeImageIdx === idx ? 'border-[#F7B731]' : 'border-transparent'
                    }`}
                  >
                    <img
                      src={item.url}
                      alt={item.caption ?? property.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
            {cleanVideoUrl && (
              <a
                href={cleanVideoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#1A1A1D] underline underline-offset-4"
              >
                <PlayCircle className="w-4 h-4" />
                <span>Watch property walkthrough video</span>
              </a>
            )}
          </div>

          {/* Heading & Specs */}
          <div className="space-y-3 border-b border-[#E5E0D5] pb-6">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A5A60]">
              <span className="font-semibold text-[#1A1A1D]">{humanizeLabel(property.intent)}</span>
              <span aria-hidden="true">·</span>
              <span>{humanizeLabel(property.propertyType)}</span>
              <span aria-hidden="true">·</span>
              <span>{property.city}</span>
              {property.isSample && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Sample Test Listing</span>
                </>
              )}
              {property.isVerified && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#166534] font-medium">Admin Verified</span>
                </>
              )}
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-semibold text-[#1A1A1D] leading-tight">
              {property.title}
            </h1>
            <p className="text-sm text-[#5A5A60]">{property.address}</p>
          </div>

          {/* Specification Matrix */}
          <section>
            <h2 className="text-lg font-semibold text-[#1A1A1D] mb-4">Property Specifications</h2>
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 bg-white border border-[#E5E0D5] rounded-xl p-5">
              {[
                ['Area', `${property.areaSqft.toLocaleString('en-IN')} sq.ft`],
                ['Configuration', property.bhk ? `${property.bhk} BHK` : 'Commercial / Open'],
                ['Bathrooms', property.bathrooms ? String(property.bathrooms) : '—'],
                ['Furnishing', humanizeLabel(property.furnishing)],
                ['Facing', property.facing || '—'],
                ['Parking', property.parking || '—'],
                [
                  'Floor',
                  property.floorNumber !== null && property.floorNumber !== undefined
                    ? `${property.floorNumber} of ${property.totalFloors ?? '—'}`
                    : '—',
                ],
                ['Status', humanizeLabel(property.constructionStatus)],
                ['Water Supply', property.waterSupply || '—'],
                ['RERA', property.reraNumber ? `${humanizeLabel(property.reraStatus)} (${property.reraNumber})` : humanizeLabel(property.reraStatus)],
                ['Vastu', property.vastuCompliant ? 'Compliant' : 'Not specified'],
                ['Home Loan', property.loanAvailable ? 'Available' : 'Not specified'],
              ].map(([label, val]) => (
                <div key={label} className="border-b border-[#E5E0D5]/60 pb-2.5">
                  <dt className="text-xs text-[#5A5A60]">{label}</dt>
                  <dd className="text-sm font-medium text-[#1A1A1D] mt-0.5 tabular-nums">{val}</dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Description */}
          <section>
            <h2 className="text-lg font-semibold text-[#1A1A1D] mb-3">Overview</h2>
            <p className="text-sm sm:text-[15px] text-[#2D2D32] leading-relaxed whitespace-pre-line">
              {property.description}
            </p>
          </section>

          {/* Amenities */}
          {property.amenities && property.amenities.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold text-[#1A1A1D] mb-3">Amenities</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-sm text-[#1A1A1D]">
                {property.amenities.map((amenity) => (
                  <div
                    key={amenity}
                    className="px-3.5 py-2.5 rounded-lg bg-white border border-[#E5E0D5]"
                  >
                    {amenity}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* OpenStreetMap */}
          {property.latitude && property.longitude && (
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#1A1A1D]">Location Map</h2>
              <PropertyMap
                center={[Number(property.latitude), Number(property.longitude)]}
                zoom={14}
                properties={[property]}
                className="h-72 w-full"
              />
              <p className="text-xs text-[#5A5A60]">
                Coordinates: {Number(property.latitude).toFixed(4)}, {Number(property.longitude).toFixed(4)} · OpenStreetMap
              </p>
            </section>
          )}

          {/* Reviews */}
          <section className="space-y-4 border-t border-[#E5E0D5] pt-8">
            <h2 className="text-lg font-semibold text-[#1A1A1D]">
              Locality & Property Reviews ({property.reviews.length})
            </h2>

            <form onSubmit={handleReviewSubmit} className="bg-white border border-[#E5E0D5] rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-[#5A5A60]">Rating</span>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    aria-label={`${star} stars`}
                    onClick={() => setReviewRating(star)}
                    className="p-1 text-[#1A1A1D]"
                  >
                    <Star
                      className="w-5 h-5"
                      fill={star <= reviewRating ? '#F7B731' : 'none'}
                      stroke={star <= reviewRating ? '#1A1A1D' : '#5A5A60'}
                    />
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                required
                minLength={5}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share a factual note about the neighborhood, connectivity, or building..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm"
              />
              <button
                type="submit"
                disabled={reviewBusy}
                className="px-4 py-2 rounded-lg bg-[#1A1A1D] text-white text-sm font-medium disabled:opacity-50"
              >
                {reviewBusy ? 'Submitting...' : user ? 'Post Review' : 'Sign In to Review'}
              </button>
            </form>

            {property.reviews.length === 0 ? (
              <p className="text-sm text-[#5A5A60]">No reviews yet for this listing.</p>
            ) : (
              <div className="space-y-3">
                {property.reviews.map((rev) => (
                  <div key={rev.id} className="p-4 rounded-xl bg-white border border-[#E5E0D5]">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#5A5A60]">
                      <span className="font-semibold text-[#1A1A1D]">{rev.authorName}</span>
                      <span className="tabular-nums">
                        {rev.rating}/5 · {new Date(rev.createdAt).toLocaleDateString('en-IN')}
                      </span>
                    </div>
                    <p className="text-sm text-[#2D2D32] mt-1.5">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Sticky Purchase / Contact Module */}
        <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-20">
          <div className="bg-white border border-[#E5E0D5] rounded-xl p-6 space-y-5">
            <div>
              <p className="text-xs text-[#5A5A60]">
                {property.intent === 'rent' || property.intent === 'lease' || property.intent === 'pg'
                  ? 'Monthly Rent'
                  : 'Asking Price'}
              </p>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#1A1A1D] mt-0.5">
                {formatInrCompact(property.priceInr, property.intent)}
              </p>
              <p className="text-xs text-[#5A5A60] mt-1 tabular-nums">
                Exact: {formatInr(property.priceInr)}
                {property.depositInr ? ` · Deposit ${formatInr(property.depositInr)}` : ''}
                {property.maintenanceInr && Number(property.maintenanceInr) > 0
                  ? ` · Maint. ${formatInr(property.maintenanceInr)}`
                  : ''}
              </p>
            </div>

            <button
              type="button"
              onClick={handleToggleShortlist}
              className="w-full h-11 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm font-medium text-[#1A1A1D] flex items-center justify-center gap-2 hover:bg-[#F2EFE9]"
            >
              <Heart className="w-4 h-4" fill={property.isShortlisted ? '#1A1A1D' : 'none'} />
              <span>{property.isShortlisted ? 'Saved in Shortlist' : 'Save to Shortlist'}</span>
            </button>

            <div className="border-t border-[#E5E0D5] pt-4 space-y-3">
              <h2 className="text-sm font-semibold text-[#1A1A1D]">Direct Owner Contact</h2>

              {property.isContactUnlocked && property.ownerContact ? (
                <div className="space-y-3 bg-[#FAF8F4] border border-[#E5E0D5] rounded-lg p-4">
                  <div>
                    <p className="text-xs text-[#5A5A60]">Owner / Representative</p>
                    <p className="text-sm font-semibold text-[#1A1A1D]">{property.ownerContact.name}</p>
                    <p className="font-mono tabular-nums text-sm text-[#1A1A1D] mt-0.5">
                      {property.ownerContact.phone}
                    </p>
                    {property.ownerContact.email && (
                      <p className="text-xs text-[#5A5A60] mt-0.5">{property.ownerContact.email}</p>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={`tel:${property.ownerContact.phone.replace(/\s+/g, '')}`}
                      className="h-10 rounded-lg bg-[#1A1A1D] text-white text-xs font-medium flex items-center justify-center gap-1.5"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call</span>
                    </a>
                    {waHref && (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-10 rounded-lg bg-[#F7B731] text-[#1A1A1D] text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-[#5A5A60] leading-relaxed">
                    Phone and WhatsApp details are protected server-side. Unlock directly using an active Buyer/Tenant subscription.
                  </p>
                  <button
                    type="button"
                    disabled={unlocking}
                    onClick={handleUnlockContact}
                    className="w-full h-11 rounded-lg bg-[#F7B731] hover:bg-[#E5A41F] text-[#1A1A1D] text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                  >
                    <Lock className="w-4 h-4" />
                    <span>{unlocking ? 'Checking Plan...' : 'Unlock Owner Contact'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Enquiry Form */}
          <form
            onSubmit={handleEnquiry}
            className="bg-white border border-[#E5E0D5] rounded-xl p-6 space-y-3"
          >
            <h2 className="text-sm font-semibold text-[#1A1A1D]">Send Property Enquiry</h2>
            <input
              type="text"
              required
              value={enqName}
              onChange={(e) => setEnqName(e.target.value)}
              placeholder="Your full name"
              className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm"
            />
            <input
              type="email"
              required
              value={enqEmail}
              onChange={(e) => setEnqEmail(e.target.value)}
              placeholder="Email address"
              className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm"
            />
            <input
              type="tel"
              required
              value={enqPhone}
              onChange={(e) => setEnqPhone(e.target.value)}
              placeholder="Mobile number (+91...)"
              className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm"
            />
            <textarea
              rows={3}
              required
              value={enqMessage}
              onChange={(e) => setEnqMessage(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm"
            />
            <button
              type="submit"
              disabled={enqBusy}
              className="w-full h-10 rounded-lg bg-[#1A1A1D] text-white text-sm font-medium hover:bg-[#2A2A2F] disabled:opacity-50"
            >
              {enqBusy ? 'Sending...' : 'Submit Enquiry'}
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
