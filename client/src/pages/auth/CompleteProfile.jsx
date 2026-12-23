import React, { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ImagePlus, MapPin, Store } from 'lucide-react';
import api from '../../services/api';
import AuthLayout from '../../components/auth/AuthLayout';
import CategoryPicker from '../../components/auth/CategoryPicker';
import { FieldError, FormAlert, inputClass, labelClass } from '../../components/auth/FormNotes';
import { useAuth } from '../../context/AuthContext';

const SubmitButton = ({ isSaving, children }) => (
  <button
    type="submit"
    disabled={isSaving}
    className="btn-primary w-full py-3.5 text-sm font-bold shadow-md flex items-center justify-center gap-2"
  >
    <span>{isSaving ? 'Saving...' : children}</span>
    {!isSaving && <ArrowRight className="w-4 h-4" />}
  </button>
);

const BuyerProfileForm = ({ onSave, isSaving, error }) => {
  const [address, setAddress] = useState('');
  const [addressError, setAddressError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!address.trim()) {
      setAddressError('Please enter a delivery address');
      return;
    }
    const data = new FormData();
    data.append('address', address.trim());
    onSave(data);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <FormAlert message={error} />
      <div>
        <label htmlFor="delivery-address" className={labelClass}>
          Delivery address <span className="text-rose-500">*</span>
        </label>
        <div className="relative">
          <MapPin className="w-4 h-4 text-bakery-400 absolute left-4 top-3.5 pointer-events-none" />
          <textarea
            id="delivery-address"
            rows={3}
            value={address}
            onChange={(e) => {
              setAddress(e.target.value);
              setAddressError('');
            }}
            placeholder="House, street, area and city"
            autoComplete="street-address"
            aria-invalid={Boolean(addressError)}
            aria-describedby="delivery-address-error"
            className={inputClass(addressError, 'pl-11')}
          />
        </div>
        <FieldError id="delivery-address-error" message={addressError} />
      </div>
      <SubmitButton isSaving={isSaving}>Complete Profile</SubmitButton>
    </form>
  );
};

const StoreInformationForm = ({ initialName, onSave, isSaving, error }) => {
  const [form, setForm] = useState({ bakeryName: initialName, bio: '', storeAddress: '' });
  const [chosen, setChosen] = useState([]);
  const [logo, setLogo] = useState(null);
  const [preview, setPreview] = useState('');
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!logo) return undefined;
    const url = URL.createObjectURL(logo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logo]);

  const change = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const found = {
      bakeryName: form.bakeryName.trim() ? '' : 'Store name is required',
      bio: form.bio.trim() ? '' : 'Store description is required',
      storeAddress: form.storeAddress.trim() ? '' : 'Store address is required',
      bakeryCategories: chosen.length ? '' : 'Please choose at least one bakery category'
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;

    const data = new FormData();
    Object.entries(form).forEach(([key, value]) => data.append(key, value.trim()));
    data.append('bakeryCategories', JSON.stringify(chosen));
    if (logo) data.append('logo', logo);
    onSave(data);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <FormAlert message={error} />

      <div>
        <label htmlFor="store-name" className={labelClass}>
          Store name <span className="text-rose-500">*</span>
        </label>
        <div className="relative">
          <Store className="w-4 h-4 text-bakery-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="store-name"
            type="text"
            value={form.bakeryName}
            onChange={(e) => change('bakeryName', e.target.value)}
            placeholder="e.g. Sweet Delights Bakery"
            aria-invalid={Boolean(errors.bakeryName)}
            aria-describedby="store-name-error"
            className={inputClass(errors.bakeryName, 'pl-11')}
          />
        </div>
        <FieldError id="store-name-error" message={errors.bakeryName} />
      </div>

      <div>
        <label htmlFor="store-description" className={labelClass}>
          Store description <span className="text-rose-500">*</span>
        </label>
        <textarea
          id="store-description"
          rows={3}
          value={form.bio}
          onChange={(e) => change('bio', e.target.value)}
          placeholder="What do you bake, and what is it known for?"
          aria-invalid={Boolean(errors.bio)}
          aria-describedby="store-description-error"
          className={inputClass(errors.bio)}
        />
        <FieldError id="store-description-error" message={errors.bio} />
      </div>

      <div>
        <label htmlFor="store-address" className={labelClass}>
          Store address <span className="text-rose-500">*</span>
        </label>
        <div className="relative">
          <MapPin className="w-4 h-4 text-bakery-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="store-address"
            type="text"
            value={form.storeAddress}
            onChange={(e) => change('storeAddress', e.target.value)}
            placeholder="Area and city, e.g. Clifton, Karachi"
            aria-invalid={Boolean(errors.storeAddress)}
            aria-describedby="store-address-error"
            className={inputClass(errors.storeAddress, 'pl-11')}
          />
        </div>
        <FieldError id="store-address-error" message={errors.storeAddress} />
      </div>

      <div>
        <CategoryPicker
          chosen={chosen}
          onChange={(names) => {
            setChosen(names);
            setErrors((prev) => ({ ...prev, bakeryCategories: '' }));
          }}
        />
        <FieldError id="store-categories-error" message={errors.bakeryCategories} />
      </div>

      <div>
        <span className={labelClass}>
          Store logo <span className="text-[11px] text-bakery-500 font-normal lowercase">(optional)</span>
        </span>
        <label className="flex items-center gap-3 p-3 rounded-xl border border-dashed border-bakery-300 hover:bg-bakery-50 cursor-pointer focus-within:ring-2 focus-within:ring-caramel">
          {preview ? (
            <img src={preview} alt="Chosen store logo" className="w-12 h-12 rounded-lg object-cover" />
          ) : (
            <ImagePlus className="w-5 h-5 text-caramel" />
          )}
          <span className="text-xs font-medium text-bakery-700 truncate">
            {logo ? logo.name : 'Choose a JPG, PNG or WebP picture'}
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setLogo(e.target.files?.[0] || null)}
            className="sr-only"
          />
        </label>
      </div>

      <SubmitButton isSaving={isSaving}>Submit</SubmitButton>
    </form>
  );
};

const CompleteProfile = () => {
  const { pendingAuth, setPendingAuth } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [submittedMessage, setSubmittedMessage] = useState('');

  const onboardingToken = pendingAuth?.onboardingToken;
  const isSeller = pendingAuth?.role === 'seller';

  if (submittedMessage) {
    return (
      <AuthLayout
        headline="Your store request is on its way"
        benefits={['An admin reviews every new store', 'You can sign in as soon as it is approved']}
        footerNote="Seller approval"
        formTitle="Awaiting admin approval"
        formSubtitle="Nothing else is needed from you right now"
      >
        <div role="status" className="text-center space-y-5 py-4">
          <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
          <p className="text-sm text-bakery-800 leading-relaxed">{submittedMessage}</p>
          <Link to="/login" className="btn-primary inline-flex text-sm py-2.5 px-6">
            Back to Sign In
          </Link>
        </div>
      </AuthLayout>
    );
  }

  if (!onboardingToken) return <Navigate to="/login" replace />;

  const handleSave = async (data) => {
    setIsSaving(true);
    setError('');
    try {
      const res = await api.post('/auth/complete-profile', data, {
        headers: { Authorization: `Bearer ${onboardingToken}`, 'Content-Type': 'multipart/form-data' }
      });
      if (isSeller) {
        setSubmittedMessage(res.data.message);
        setPendingAuth(null);
      } else {
        // The sign-in page clears the finished sign-up
        navigate('/login', { replace: true, state: { message: res.data.message, email: pendingAuth.email } });
      }
    } catch (err) {
      setError(
        err.response?.status === 401
          ? 'This step has expired. Please sign in to continue.'
          : err.message
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AuthLayout
      headline={isSeller ? 'Tell buyers about your store' : 'One last step before you order'}
      benefits={
        isSeller
          ? ['Buyers see your store name, description and logo', 'An admin checks every new store before it opens']
          : ['We fill in this address at checkout', 'You can change it any time in your profile']
      }
      footerNote="Email verified"
      formTitle={isSeller ? 'Store information' : 'Complete your profile'}
      formSubtitle={
        location.state?.message ||
        (isSeller ? 'The admin uses these details to approve your store' : 'Where should your orders be delivered?')
      }
      footerLinkText="Want to finish later?"
      footerLinkAction="Back to sign in"
      footerLinkTo="/login"
    >
      {isSeller ? (
        <StoreInformationForm
          initialName={pendingAuth.bakeryName || ''}
          onSave={handleSave}
          isSaving={isSaving}
          error={error}
        />
      ) : (
        <BuyerProfileForm onSave={handleSave} isSaving={isSaving} error={error} />
      )}
    </AuthLayout>
  );
};

export default CompleteProfile;
