import { useState } from 'react';
import { UploadCloud, X } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { COMMON_AMENITIES, INDIAN_CITIES } from '../lib/format.ts';
import { PropertyMap } from './PropertyMap.tsx';
import type { UserProfile } from '../types.ts';

interface PostPropertyViewProps {
  user: UserProfile | null;
  onRequireSignIn: () => void;
  onSubmitted: () => void;
  onNavigatePlans: () => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const STEPS = ['Location & Type', 'Specs & Compliance', 'Photos & Video', 'Owner Details'];

export function PostPropertyView({
  user,
  onRequireSignIn,
  onSubmitted,
  onNavigatePlans,
  onToast,
}: PostPropertyViewProps) {
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [title, setTitle] = useState('');
  const [intent, setIntent] = useState('buy');
  const [propertyType, setPropertyType] = useState('apartment');
  const [priceInr, setPriceInr] = useState('');
  const [maintenanceInr, setMaintenanceInr] = useState('');
  const [depositInr, setDepositInr] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [locality, setLocality] = useState('');
  const [stateName, setStateName] = useState('Karnataka');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({ lat: 12.9716, lng: 77.5946 });

  const [bhk, setBhk] = useState('2');
  const [bathrooms, setBathrooms] = useState('2');
  const [areaSqft, setAreaSqft] = useState('');
  const [furnishing, setFurnishing] = useState('semi_furnished');
  const [facing, setFacing] = useState('East');
  const [parking, setParking] = useState('1 Covered');
  const [floorNumber, setFloorNumber] = useState('3');
  const [totalFloors, setTotalFloors] = useState('10');
  const [constructionStatus, setConstructionStatus] = useState('ready_to_move');
  const [waterSupply, setWaterSupply] = useState('24x7 Municipal');
  const [reraStatus, setReraStatus] = useState('not_applicable');
  const [reraNumber, setReraNumber] = useState('');
  const [vastuCompliant, setVastuCompliant] = useState(false);
  const [loanAvailable, setLoanAvailable] = useState(false);
  const [amenities, setAmenities] = useState<string[]>(['Lift', 'Power Backup']);
  const [description, setDescription] = useState('');

  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [videoUrl, setVideoUrl] = useState('');

  const [ownerContactName, setOwnerContactName] = useState(user?.fullName ?? '');
  const [ownerPhone, setOwnerPhone] = useState(user?.phone ?? '');
  const [ownerWhatsapp, setOwnerWhatsapp] = useState(user?.phone ?? '');
  const [ownerEmail, setOwnerEmail] = useState(user?.email ?? '');

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-3xl font-semibold text-[#1A1A1D]">Post Your Property</h1>
        <p className="text-sm text-[#5A5A60]">
          Sign in to list residential, PG, or commercial properties directly with zero brokerage. Your listing enters our moderation queue before publishing.
        </p>
        <button
          type="button"
          onClick={onRequireSignIn}
          className="px-6 py-3 rounded-lg bg-[#F7B731] text-[#1A1A1D] text-sm font-semibold"
        >
          Sign In to Continue
        </button>
      </div>
    );
  }

  const toggleAmenity = (item: string) => {
    setAmenities((prev) => (prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]));
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (imageUrls.length >= 8) {
      onToast('Maximum 8 images per listing.', 'info');
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const resp = await authFetch('/api/uploads', {
        method: 'POST',
        body: formData,
      });
      const data = (await resp.json()) as { url?: string; error?: string };
      if (!resp.ok || !data.url) throw new Error(data.error || 'Upload failed.');
      setImageUrls((prev) => [...prev, data.url!]);
      onToast('Image uploaded successfully.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to upload image.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const resp = await authFetch('/api/properties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          intent,
          propertyType,
          priceInr: Number(priceInr),
          maintenanceInr: maintenanceInr ? Number(maintenanceInr) : null,
          depositInr: depositInr ? Number(depositInr) : null,
          city,
          locality,
          state: stateName,
          address,
          latitude: coords.lat,
          longitude: coords.lng,
          bhk: propertyType === 'office' || propertyType === 'shop' ? null : Number(bhk),
          bathrooms: Number(bathrooms),
          areaSqft: Number(areaSqft),
          furnishing,
          facing,
          parking,
          floorNumber: Number(floorNumber),
          totalFloors: Number(totalFloors),
          constructionStatus,
          waterSupply,
          reraStatus,
          reraNumber: reraNumber || undefined,
          vastuCompliant,
          loanAvailable,
          amenities,
          description,
          videoUrl,
          imageUrls,
          ownerContactName,
          ownerPhone,
          ownerWhatsapp,
          ownerEmail,
        }),
      });
      const data = (await resp.json()) as { error?: string; code?: string };
      if (!resp.ok) {
        onToast(data.error || 'Unable to submit listing.', 'error');
        if (data.code === 'LISTING_LIMIT_REACHED') {
          onNavigatePlans();
        }
        return;
      }
      onToast('Listing submitted for administrator review.', 'success');
      onSubmitted();
    } catch {
      onToast('Network error submitting property.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-8">
      <div className="border-b border-[#E5E0D5] pb-5">
        <p className="text-xs text-[#5A5A60] mb-1">Zero Brokerage Listing Workflow</p>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1A1D]">
          Post a Property
        </h1>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => setStep(idx)}
            className={`px-3 py-2.5 rounded-lg text-xs font-medium border text-left transition-colors ${
              step === idx
                ? 'bg-[#1A1A1D] text-white border-[#1A1A1D]'
                : 'bg-white text-[#5A5A60] border-[#E5E0D5]'
            }`}
          >
            {idx + 1}. {label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-[#E5E0D5] rounded-2xl p-6 space-y-6">
        {step === 0 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Property Title</label>
                <input required minLength={5} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Corner 3 BHK Apartment near Indiranagar Metro" className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Listing Category</label>
                <select value={intent} onChange={(e) => setIntent(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm">
                  <option value="buy">Buy / Sell</option>
                  <option value="rent">Rent</option>
                  <option value="lease">Lease</option>
                  <option value="pg">PG / Hostel</option>
                  <option value="commercial">Commercial</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Property Type</label>
                <select value={propertyType} onChange={(e) => setPropertyType(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm">
                  <option value="apartment">Apartment</option>
                  <option value="villa">Villa</option>
                  <option value="builder_floor">Builder Floor</option>
                  <option value="penthouse">Penthouse</option>
                  <option value="office">Office</option>
                  <option value="shop">Shop / Retail</option>
                  <option value="pg">PG / Co-living</option>
                  <option value="plot">Plot / Land</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Price / Monthly Rent (₹)</label>
                <input type="number" required min="1" value={priceInr} onChange={(e) => setPriceInr(e.target.value)} placeholder="e.g. 45000" className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">City</label>
                <select value={city} onChange={(e) => setCity(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm">
                  {INDIAN_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Locality</label>
                <input required value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="Indiranagar" className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">State</label>
                <input required value={stateName} onChange={(e) => setStateName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Full Address</label>
                <input required minLength={5} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Building name, street, landmark, PIN code" className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[#5A5A60]">
                Pin Property Coordinates on Map ({coords.lat}, {coords.lng})
              </p>
              <PropertyMap
                center={[coords.lat, coords.lng]}
                zoom={11}
                pickerValue={coords}
                onPickLocation={setCoords}
                className="h-60 w-full"
              />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">BHK</label>
                <input type="number" min="0" value={bhk} onChange={(e) => setBhk(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Bathrooms</label>
                <input type="number" min="0" value={bathrooms} onChange={(e) => setBathrooms(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Super Area (sq.ft)</label>
                <input type="number" required min="1" value={areaSqft} onChange={(e) => setAreaSqft(e.target.value)} placeholder="1450" className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Furnishing</label>
                <select value={furnishing} onChange={(e) => setFurnishing(e.target.value)} className="w-full h-10 px-2.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm">
                  <option value="unfurnished">Unfurnished</option>
                  <option value="semi_furnished">Semi-Furnished</option>
                  <option value="fully_furnished">Fully Furnished</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Facing</label>
                <input value={facing} onChange={(e) => setFacing(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Floor</label>
                <input type="number" value={floorNumber} onChange={(e) => setFloorNumber(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Total Floors</label>
                <input type="number" value={totalFloors} onChange={(e) => setTotalFloors(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Parking</label>
                <input value={parking} onChange={(e) => setParking(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Water Supply</label>
                <input value={waterSupply} onChange={(e) => setWaterSupply(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Maintenance (₹)</label>
                <input type="number" min="0" value={maintenanceInr} onChange={(e) => setMaintenanceInr(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Deposit (₹)</label>
                <input type="number" min="0" value={depositInr} onChange={(e) => setDepositInr(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Construction Status</label>
                <select value={constructionStatus} onChange={(e) => setConstructionStatus(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm">
                  <option value="ready_to_move">Ready to Move</option>
                  <option value="under_construction">Under Construction</option>
                  <option value="new_launch">New Launch</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">RERA Status</label>
                <select value={reraStatus} onChange={(e) => setReraStatus(e.target.value)} className="w-full h-10 px-2.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm">
                  <option value="not_applicable">Not Applicable</option>
                  <option value="registered">Registered</option>
                  <option value="applied">Applied</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">RERA Number</label>
                <input value={reraNumber} onChange={(e) => setReraNumber(e.target.value)} placeholder="Optional" className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
            </div>

            <div className="flex flex-wrap gap-6 pt-1">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={vastuCompliant} onChange={(e) => setVastuCompliant(e.target.checked)} className="w-4 h-4 accent-[#1A1A1D]" />
                <span>Vastu Compliant</span>
              </label>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={loanAvailable} onChange={(e) => setLoanAvailable(e.target.checked)} className="w-4 h-4 accent-[#1A1A1D]" />
                <span>Home Loan Available</span>
              </label>
            </div>

            <div>
              <p className="text-xs font-medium text-[#5A5A60] mb-2">Amenities</p>
              <div className="flex flex-wrap gap-2">
                {COMMON_AMENITIES.map((a) => {
                  const active = amenities.includes(a);
                  return (
                    <button
                      key={a}
                      type="button"
                      onClick={() => toggleAmenity(a)}
                      className={`px-3 py-1.5 rounded-lg text-xs border transition-colors ${
                        active ? 'bg-[#1A1A1D] text-white border-[#1A1A1D]' : 'bg-[#FAF8F4] text-[#1A1A1D] border-[#E5E0D5]'
                      }`}
                    >
                      {a}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A5A60] mb-1">Description</label>
              <textarea required minLength={15} rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe layout, natural light, neighborhood connectivity, and terms..." className="w-full px-3 py-2 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div className="border-2 border-dashed border-[#E5E0D5] rounded-xl p-8 text-center bg-[#FAF8F4]">
              <UploadCloud className="w-8 h-8 mx-auto text-[#5A5A60] mb-2" />
              <p className="text-sm font-medium text-[#1A1A1D]">Upload Property Photos</p>
              <p className="text-xs text-[#5A5A60] mt-1">JPEG, PNG, or WebP · Max 8 MB each · Up to 8 images</p>
              <label className="mt-4 inline-flex items-center px-5 py-2.5 rounded-lg bg-[#1A1A1D] text-white text-xs font-semibold cursor-pointer hover:bg-[#2A2A2F]">
                <span>{uploading ? 'Uploading...' : 'Select Image'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileUpload}
                  disabled={uploading}
                  className="sr-only"
                />
              </label>
            </div>

            {imageUrls.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {imageUrls.map((url, idx) => (
                  <div key={url} className="relative aspect-[4/3] rounded-lg overflow-hidden border border-[#E5E0D5] bg-[#F2EFE9]">
                    <img src={url} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setImageUrls((prev) => prev.filter((u) => u !== url))}
                      className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-white text-[#1A1A1D] flex items-center justify-center border border-[#E5E0D5]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#5A5A60] mb-1">Walkthrough Video URL (Optional)</label>
              <input type="url" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://youtube.com/watch?v=..." className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Owner / Representative Name</label>
                <input required value={ownerContactName} onChange={(e) => setOwnerContactName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Mobile Phone</label>
                <input required value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} placeholder="+91 ..." className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">WhatsApp Number</label>
                <input required value={ownerWhatsapp} onChange={(e) => setOwnerWhatsapp(e.target.value)} placeholder="+91 ..." className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Contact Email (Optional)</label>
                <input type="email" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
            </div>
            <p className="text-xs text-[#5A5A60] bg-[#FAF8F4] border border-[#E5E0D5] rounded-lg p-3.5">
              Your contact number is hidden from public browsing and revealed only to authenticated users with eligible active subscription quotas. Seller listing limits are enforced server-side.
            </p>
          </div>
        )}

        <div className="flex items-center justify-between pt-4 border-t border-[#E5E0D5]">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="px-4 py-2.5 rounded-lg border border-[#E5E0D5] text-sm font-medium disabled:opacity-40"
          >
            Back
          </button>
          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(3, s + 1))}
              className="px-6 py-2.5 rounded-lg bg-[#1A1A1D] text-white text-sm font-semibold"
            >
              Next Step
            </button>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 rounded-lg bg-[#F7B731] hover:bg-[#E5A41F] text-[#1A1A1D] text-sm font-semibold disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Listing for Review'}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
