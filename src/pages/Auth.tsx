
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useAuth } from '@/contexts/AuthContext';
import { Loader2, AlertCircle, Phone, Mail, MessageCircle, Lock, KeyRound, Eye, EyeOff, ScanFace, Fingerprint, X } from 'lucide-react';
import PasswordChangeModal from '@/components/PasswordChangeModal';
import { UnifiedVerification } from '@/components/auth/UnifiedVerification';
import { supabase } from '@/integrations/supabase/client';
import { smsService } from '@/services/smsService';
import { useToast } from '@/hooks/use-toast';
import { Heart } from 'lucide-react';
import { useHolidayTheme } from '@/hooks/useHolidayTheme';
import { FaceCapture } from '@/components/auth/FaceCapture';
import yedaLogoAsset from '@/assets/yeda-logo.png.asset.json';
import christmasGarland from '@/assets/christmas-garland.png.asset.json';
const YEDA_LOGO_URL = yedaLogoAsset.url;



const Auth = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPasswordChange, setShowPasswordChange] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(null);

  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);
  
  const [showEmailVerification, setShowEmailVerification] = useState(false);
  const [pendingLoginEmail, setPendingLoginEmail] = useState('');
  
  const [showSystemSelection, setShowSystemSelection] = useState(false);
  const [showWelcomeSplash, setShowWelcomeSplash] = useState(false);
  const [welcomeName, setWelcomeName] = useState('');

  // Face-ID sign-in
  const [showFaceLogin, setShowFaceLogin] = useState(false);
  const [faceLoginEmail, setFaceLoginEmail] = useState('');
  const [faceBusy, setFaceBusy] = useState(false);
  const [faceError, setFaceError] = useState('');
  const [faceVerified, setFaceVerified] = useState(false);
  const faceVerifiedRef = useRef(false);

  // Fingerprint sign-in
  const [fingerBusy, setFingerBusy] = useState(false);
  const [fingerError, setFingerError] = useState('');
  
  const { signIn, user, employee, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [microsoftEnabled, setMicrosoftEnabled] = useState(false);
  useEffect(() => {
    const url = import.meta.env.VITE_SUPABASE_URL; const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } }).then(r => r.json()).then(d => setMicrosoftEnabled(d?.external?.azure === true)).catch(() => {});
  }, []);
  const { data: holiday } = useHolidayTheme();
  const isHoliday = !!holiday;
  const splashTimeoutRef = useRef<number | null>(null);
  const postAuthHandoffStartedRef = useRef(false);
  const [postAuthSource, setPostAuthSource] = useState<string | null>(null);

  // Check for auto-login token
  React.useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const loginToken = urlParams.get('login_token');
    
    // Handle direct auto-login via token
    if (loginToken) {
      handleAutoLogin(loginToken);
      return;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const handleAuthCallback = async () => {
      const url = new URL(window.location.href);
      const hash = window.location.hash.startsWith('#')
        ? window.location.hash.substring(1)
        : window.location.hash;
      const hashParams = new URLSearchParams(hash);

      const callbackSource = url.searchParams.get('post_auth') || hashParams.get('post_auth');
      const callbackType = hashParams.get('type') || url.searchParams.get('type');
      const code = url.searchParams.get('code');
      const tokenHash = url.searchParams.get('token_hash') || hashParams.get('token_hash');
      const accessToken = hashParams.get('access_token');
      const refreshToken = hashParams.get('refresh_token');

      const isMagicLinkCallback = Boolean(
        code ||
        (accessToken && refreshToken) ||
        (tokenHash && callbackType === 'magiclink') ||
        callbackSource ||
        callbackType === 'magiclink'
      );

      if (!isMagicLinkCallback) return;

      // Guard against double-consumption (StrictMode re-mount, back-nav,
      // refresh) — magic-link tokens are single-use and Supabase will
      // immediately reject the second call as "link expired".
      const w = window as any;
      if (w.__lovableMagicLinkConsumed) return;
      w.__lovableMagicLinkConsumed = true;

      // Strip the single-use credentials from the URL *before* we exchange
      // them, so any later re-render/reload cannot replay an already-spent
      // token (which is what produced the "link expired" toast).
      try {
        const cleanParams = new URLSearchParams(url.search);
        cleanParams.delete('code');
        cleanParams.delete('token_hash');
        cleanParams.delete('type');
        if (!cleanParams.get('post_auth')) {
          cleanParams.set('post_auth', callbackSource || 'magiclink');
        }
        const cleanUrl = `${url.pathname}${cleanParams.toString() ? `?${cleanParams.toString()}` : ''}`;
        window.history.replaceState({}, document.title, cleanUrl);
      } catch {
        /* noop */
      }

      setPostAuthSource(callbackSource || 'magiclink');
      setLoading(true);
      // Show the welcome splash immediately so face-ID users see the logo
      // while we exchange the token in the background.
      if (callbackSource === 'face' || callbackSource === 'fingerprint' || callbackSource === 'auto' || tokenHash || code) {
        setShowWelcomeSplash(true);
      }
      setError('');

      try {
        if (code) {
          // Use the original URL (we already cleaned `window.location`).
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(url.toString());
          if (exchangeError) throw exchangeError;
        } else if (accessToken && refreshToken) {
          const { error: sessionError } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (sessionError) throw sessionError;
        } else if (tokenHash && callbackType === 'magiclink') {
          const { error: verifyError } = await supabase.auth.verifyOtp({
            type: 'magiclink',
            token_hash: tokenHash,
          } as any);
          if (verifyError) throw verifyError;
        }

        if (!cancelled) {
          window.history.replaceState({}, document.title, `${window.location.pathname}?post_auth=${callbackSource || 'magiclink'}`);
        }
      } catch (callbackError: any) {
        console.error('Auth callback handling failed:', callbackError);
        if (!cancelled) {
          setShowWelcomeSplash(false);
          setError(callbackError?.message || 'Face sign-in could not be completed. Please try again.');
          setPostAuthSource(null);
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    handleAuthCallback();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (splashTimeoutRef.current) {
        window.clearTimeout(splashTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (authLoading || !user || postAuthHandoffStartedRef.current) return;

    const urlParams = new URLSearchParams(window.location.search);
    const postAuth = urlParams.get('post_auth');
    const type = urlParams.get('type');
    const code = urlParams.get('code');
    const tokenHash = urlParams.get('token_hash');
    const isMagicLinkReturn = !!postAuthSource || postAuth === 'face' || postAuth === 'fingerprint' || postAuth === 'auto' || type === 'magiclink' || !!tokenHash || !!code;

    if (!isMagicLinkReturn) return;

    postAuthHandoffStartedRef.current = true;
    setShowFaceLogin(false);
    setShowEmailVerification(false);
    setShowSystemSelection(false);
    setFaceError('');
    setError('');
    const fallbackName = String(user.user_metadata?.full_name || user.user_metadata?.name || user.email || 'User');
    setPendingLoginEmail(employee?.email || user.email || '');
    setWelcomeName(
      employee?.name || fallbackName
    );
    setShowWelcomeSplash(true);

    const nextParam = urlParams.get('next');
    const safeNext = nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')
      ? nextParam
      : null;

    window.history.replaceState({}, document.title, window.location.pathname);

    splashTimeoutRef.current = window.setTimeout(() => {
      setShowWelcomeSplash(false);
      if (safeNext) {
        window.location.replace(safeNext);
      } else {
        navigate('/', { replace: true });
      }
    }, 3200);
  }, [authLoading, user, employee, navigate, postAuthSource]);

  const handleAutoLogin = async (token: string) => {
    try {
      setLoading(true);
      setError('');
      
      console.log('🔐 Attempting auto-login with token...');
      
      // Clear URL parameters
      window.history.replaceState({}, document.title, window.location.pathname);
      
      // Call the auto-login edge function
      const { data, error } = await supabase.functions.invoke('auto-login', {
        body: { token }
      });

      if (error) {
        console.error('Auto-login error:', error);
        setError('Auto-login failed. Please try logging in manually.');
        setLoading(false);
        return;
      }

      if (data.success && data.auth_url) {
        console.log('✅ Auto-login successful, redirecting...');
        // Use the magic link to authenticate
        window.location.href = data.auth_url;
      } else {
        console.error('Auto-login failed:', data.message);
        setError(data.message || 'Auto-login failed. Please try logging in manually.');
        setLoading(false);
      }
    } catch (err) {
      console.error('Auto-login error:', err);
      setError('An error occurred during auto-login. Please try logging in manually.');
      setLoading(false);
    }
  };


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      // Check network access (optional - allow login even if check fails for email migration)
      console.log('🌐 Checking network access for:', email);
      const { data: networkCheck, error: networkError } = await supabase.functions.invoke('check-network-access', {
        body: { email }
      });

      // Only block if explicitly denied (not if user not found)
      if (networkCheck && !networkCheck.allowed && networkCheck.reason !== 'User not found') {
        console.log('❌ Network access denied:', networkCheck.reason);
        setError(networkCheck.reason || 'Access denied. You must be connected to the factory network.');
        setLoading(false);
        return;
      }

      if (networkCheck?.allowed) {
        console.log('✅ Network access granted:', networkCheck.reason);
      } else {
        console.log('⚠️ Network check skipped or inconclusive, proceeding with login');
      }

      // Proceed with authentication
      console.log('🔐 Attempting login for:', email);
      const result = await signIn(email, password);
      console.log('✅ Login successful:', result);
      
      // Check if user has temporary password or requires password change
      const { data: { user } } = await supabase.auth.getUser();
      console.log('👤 User data retrieved:', user?.email);
      const requiresPasswordChange = result.requiresPasswordChange || 
                                    user?.user_metadata?.requires_password_change === true;
      
      if (requiresPasswordChange) {
        console.log('🔐 User requires password change');
        setShowPasswordChange(true);
        setLoading(false);
        return;
      }

      setPendingLoginEmail(email.toLowerCase().trim());
      // Approved (trusted) device — remembered, no code needed this time
      if (result.deviceTrusted) {
        setLoading(false);
        await handleEmailVerificationComplete();
        return;
      }
      // New / not-yet-approved device — require the sign-in code
      console.log('📧 Requiring email verification for:', email);
      setShowEmailVerification(true);
      setLoading(false);

    } catch (error: any) {
      console.error('Login error:', error);
      
      let errorMessage = 'Login failed. Please check your credentials.';
      
      if (error.message?.includes('Invalid login credentials')) {
        errorMessage = 'Invalid email or password.';
      } else if (error.message?.includes('Email not confirmed')) {
        errorMessage = 'Please check your email and click the verification link before signing in.';
      } else if (error.message?.includes('Too many requests')) {
        errorMessage = 'Too many failed login attempts. Please try again later.';
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      setError(errorMessage);
      setLoading(false);
    }
  };

  const handleEmailVerificationComplete = async () => {
    setShowEmailVerification(false);
    console.log('✅ Verification complete, proceeding...');

    // Resolve a display name for the welcome splash
    let displayName = '';
    try {
      const { data: { user } } = await supabase.auth.getUser();
      // New devices stay pending until an admin (or the user's email link) approves them.
      const metaName = (user?.user_metadata?.full_name || user?.user_metadata?.name || '').trim();
      if (metaName) {
        displayName = metaName;
      } else if (pendingLoginEmail) {
        const { data: emp } = await supabase
          .from('employees')
          .select('name')
          .ilike('email', pendingLoginEmail)
          .maybeSingle();
        if (emp?.name) displayName = emp.name;
      }
    } catch (e) {
      console.warn('Could not resolve welcome name:', e);
    }
    if (!displayName) {
      displayName = (pendingLoginEmail || email).split('@')[0].replace(/[._-]+/g, ' ');
    }
    setWelcomeName(displayName);
    setShowWelcomeSplash(true);
    setTimeout(() => {
      setShowWelcomeSplash(false);
      setShowSystemSelection(true);
    }, 2800);
  };

  const handleEmailVerificationCancel = async () => {
    await supabase.auth.signOut();
    setShowEmailVerification(false);
    setPendingLoginEmail('');
    toast({
      title: "Verification Cancelled",
      description: "You must verify your identity to sign in.",
      variant: "destructive"
    });
  };

  const handlePasswordChangeComplete = () => {
    setShowPasswordChange(false);
    setPendingLoginEmail(email.toLowerCase().trim());
    setShowEmailVerification(true);
  };

  const handleSystemSelection = (version: 'v1' | 'v2' | 'v3') => {
    console.log(`✅ User selected ${version.toUpperCase()} system`);
    const nextParam = new URLSearchParams(window.location.search).get('next');
    if (nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')) {
      window.location.replace(nextParam);
      return;
    }
    if (version === 'v3') {
      navigate('/v3');
    } else if (version === 'v2') {
      navigate('/v2');
    } else {
      navigate('/');
    }
  };

  const openFaceLogin = () => {
    setFaceError('');
    setShowFaceLogin(true);
  };

  const handleFingerprintLogin = async () => {
    setFingerError('');
    const targetEmail = email.trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@')) {
      setFingerError('Enter your work email above, then tap the fingerprint button.');
      return;
    }
    if (!window.PublicKeyCredential) {
      setFingerError('This device or browser does not support fingerprint sign-in.');
      return;
    }
    setFingerBusy(true);
    try {
      const { data: begin, error: beginErr } = await supabase.functions.invoke('fingerprint-login', {
        body: { action: 'begin', email: targetEmail },
      });
      if (beginErr) throw beginErr;
      if (!begin?.ok) {
        setFingerError(begin?.error || 'Fingerprint sign-in is not available for this account.');
        return;
      }

      const challenge = new Uint8Array(32);
      crypto.getRandomValues(challenge);
      const assertion = (await navigator.credentials.get({
        publicKey: {
          challenge,
          allowCredentials: [
            {
              id: Uint8Array.from(atob(begin.credential_id), (c) => c.charCodeAt(0)),
              type: 'public-key',
              transports: ['internal'],
            },
          ],
          timeout: 60000,
          userVerification: 'required',
        },
      })) as PublicKeyCredential | null;

      if (!assertion) throw new Error('Fingerprint was not confirmed.');

      const presentedId = btoa(String.fromCharCode(...new Uint8Array(assertion.rawId)));

      const { data, error: finishErr } = await supabase.functions.invoke('fingerprint-login', {
        body: { action: 'finish', email: targetEmail, credential_id: presentedId },
      });
      if (finishErr) throw finishErr;
      if (!data?.ok) {
        setFingerError(data?.error || 'Fingerprint not recognized. Please try again.');
        return;
      }

      toast({
        title: 'Fingerprint verified',
        description: `Welcome back, ${data.name || ''}. Signing you in…`,
      });

      if (data?.token_hash) {
        const { error: otpErr } = await supabase.auth.verifyOtp({
          token_hash: data.token_hash,
          type: (data.verification_type as any) || 'magiclink',
        });
        if (otpErr) throw otpErr;
        window.history.replaceState({}, document.title, `${window.location.pathname}?post_auth=fingerprint`);
        return;
      }
      if (data?.auth_url) {
        window.location.replace(data.auth_url);
        return;
      }
      throw new Error('Fingerprint sign-in response was incomplete. Please try again.');
    } catch (err: any) {
      console.error('Fingerprint login failed:', err);
      setFingerError(
        err?.name === 'NotAllowedError'
          ? 'The fingerprint prompt was cancelled or timed out.'
          : err?.message || 'Fingerprint sign-in failed. Please try again.',
      );
    } finally {
      setFingerBusy(false);
    }
  };

  const handleFaceCapture = async (descriptor: number[]) => {
    // Hard guard: never submit twice in a single session.
    if (faceVerifiedRef.current) return;
    setFaceBusy(true);
    setFaceError('');
    try {
      // Auto-identify: server searches all enrolled faces, no email needed.
      const { data, error } = await supabase.functions.invoke('face-login', {
        body: { descriptor },
      });
      if (error) throw error;
      if (!data?.ok) {
        setFaceError(data?.error || "We couldn't recognize you. Try again, or sign in with your password.");
        return;
      }
      // Lock immediately so the autoScan loop can't fire again while we
      // exchange the magic-link token below.
      faceVerifiedRef.current = true;
      setFaceVerified(true);
      toast({
        title: 'Face recognized',
        description: `Welcome back, ${data.name || ''}. Signing you in…`,
      });

      // Consume the magic-link token in-place via verifyOtp so we never leave
      // this origin. Using auth_url would route through Supabase's verify
      // endpoint and fall back to the configured Site URL (wrong system) when
      // the current origin isn't in the redirect allow-list.
      if (data?.token_hash) {
        const { error: otpErr } = await supabase.auth.verifyOtp({
          token_hash: data.token_hash,
          type: (data.verification_type as any) || 'magiclink',
        });
        if (otpErr) throw otpErr;
        // Clean URL and let the auth state listener route us into the app.
        window.history.replaceState({}, document.title, `${window.location.pathname}?post_auth=face`);
        return;
      }

      // Last-resort fallback: full action URL (may bounce via Site URL).
      if (data?.auth_url) {
        window.location.replace(data.auth_url);
        return;
      }

      throw new Error('Face sign-in response was incomplete. Please try again.');
    } catch (err: any) {
      console.error('Face login failed:', err);
      setFaceError(err?.message || 'Face sign-in failed. Please try again.');
      faceVerifiedRef.current = false;
      setFaceVerified(false);
    } finally {
      setFaceBusy(false);
    }
  };


  // Show unified verification screen (email → biometric → DOB fallbacks)
  if (showEmailVerification) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 to-amber-50 flex items-center justify-center p-4">
        <UnifiedVerification
          email={pendingLoginEmail}
          onVerificationComplete={handleEmailVerificationComplete}
          onCancel={handleEmailVerificationCancel}
        />
      </div>
    );
  }

  // Welcome splash — shown after successful verification, before system selection
  if (showWelcomeSplash) {
    return (
      <div
        className="min-h-screen w-full flex items-center justify-center relative overflow-hidden"
        style={{
          background:
            'radial-gradient(900px 600px at 50% 30%, rgba(201,168,76,0.18) 0%, transparent 60%), linear-gradient(160deg, #04382a 0%, #064e3b 55%, #021a0c 100%)',
          fontFamily: "'Fira Sans', system-ui, sans-serif",
        }}
      >
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.06] pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(rgba(201,168,76,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(201,168,76,0.6) 1px, transparent 1px)',
            backgroundSize: '56px 56px',
          }}
        />
        <div className="relative z-10 flex flex-col items-center text-center px-6 splash-fade-in">
          <div
            className="p-6 rounded-3xl shadow-2xl mb-8 splash-logo-pop"
            style={{ background: '#04382a', border: '1px solid rgba(201,168,76,0.3)' }}
          >
            <img
              src={YEDA_LOGO_URL}
              alt="Great Agro Coffee"
              className="h-28 w-auto object-contain"
            />
          </div>
          <p
            className="text-xs uppercase tracking-[0.4em] mb-3"
            style={{ color: 'rgba(201,168,76,0.9)' }}
          >
            Welcome to
          </p>
          <h1
            className="text-5xl md:text-6xl mb-6"
            style={{
              fontFamily: "'DM Serif Display', Georgia, serif",
              color: '#f5f0e0',
              letterSpacing: '-0.02em',
              lineHeight: 1.05,
            }}
          >
            Great Agro <em style={{ color: '#c9a84c', fontStyle: 'italic' }}>Coffee</em>
          </h1>
          <div
            className="h-px w-32 mb-6"
            style={{ background: 'linear-gradient(90deg, transparent, rgba(201,168,76,0.6), transparent)' }}
          />
          <p
            className="text-2xl md:text-3xl capitalize"
            style={{ fontFamily: "'DM Serif Display', Georgia, serif", color: 'rgba(245,240,224,0.92)' }}
          >
            Hello, {welcomeName}
          </p>
          <div className="mt-10 flex items-center gap-2 text-xs uppercase tracking-widest" style={{ color: 'rgba(245,240,224,0.5)' }}>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Preparing your workspace
          </div>
        </div>

        <style>{`
          @keyframes splashFadeIn {
            from { opacity: 0; transform: translateY(8px); }
            to { opacity: 1; transform: translateY(0); }
          }
          @keyframes splashLogoPop {
            0% { opacity: 0; transform: scale(0.85); }
            60% { opacity: 1; transform: scale(1.04); }
            100% { opacity: 1; transform: scale(1); }
          }
          .splash-fade-in { animation: splashFadeIn 700ms ease-out both; }
          .splash-logo-pop { animation: splashLogoPop 900ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
        `}</style>
      </div>
    );
  }

  // Show system selection screen after successful login
  if (showSystemSelection) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-6"
        style={{ background: '#064e3b', fontFamily: "'Fira Sans', system-ui, sans-serif" }}
      >
        <div className="w-full max-w-lg">
          <div className="text-center mb-8">
            <div className="flex justify-center mb-5">
              <div className="p-4 rounded-2xl shadow-xl" style={{ background: '#04382a', border: '1px solid rgba(201,168,76,0.25)' }}>
                <img src={YEDA_LOGO_URL} alt="Great Agro Coffee" className="h-16 w-auto object-contain" />
              </div>
            </div>
            <h1
              className="text-4xl mb-2"
              style={{ fontFamily: "'DM Serif Display', Georgia, serif", color: '#f5f0e0', letterSpacing: '-0.01em' }}
            >
              Welcome back
            </h1>
            <p style={{ color: 'rgba(245,240,224,0.7)' }}>Choose which workspace to enter</p>
          </div>

          <div
            className="rounded-2xl p-6 space-y-3 shadow-2xl"
            style={{ background: '#04382a', border: '1px solid rgba(201,168,76,0.2)' }}
          >
            <button
              onClick={() => handleSystemSelection('v1')}
              className="w-full h-20 rounded-xl text-lg font-medium transition-all hover:opacity-95 hover:-translate-y-0.5"
              style={{ background: 'linear-gradient(135deg, #c9a84c 0%, #b08e2e 100%)', color: '#064e3b', fontFamily: "'Fira Sans', system-ui, sans-serif" }}
            >
              Enter V1 System
            </button>
            <button
              onClick={() => handleSystemSelection('v2')}
              className="w-full h-20 rounded-xl text-lg font-medium transition-all hover:bg-[rgba(201,168,76,0.08)]"
              style={{ border: '1px solid rgba(201,168,76,0.4)', color: '#f5f0e0', background: 'transparent', fontFamily: "'Fira Sans', system-ui, sans-serif" }}
            >
              Enter V2 System
            </button>
            <button
              onClick={() => handleSystemSelection('v3')}
              className="w-full h-20 rounded-xl text-lg font-medium transition-all hover:bg-[rgba(201,168,76,0.08)]"
              style={{ border: '1px solid rgba(201,168,76,0.4)', color: '#f5f0e0', background: 'transparent', fontFamily: "'Fira Sans', system-ui, sans-serif" }}
            >
              <span className="block">Enter V3 — Export Site</span>
              <span className="block text-xs mt-1" style={{ color: 'rgba(245,240,224,0.6)' }}>Receiving, quality lab, stores, production, trade & export</span>
            </button>
          </div>
        </div>
      </div>
    );
  }


  return (

    <div
      className="min-h-screen w-full grid lg:grid-cols-2 relative overflow-hidden"
      style={{ background: '#f5f0e0', fontFamily: "'Fira Sans', system-ui, sans-serif" }}
    >
      <style>{`
        @keyframes authRise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
        @keyframes authOrb { 0%, 100% { transform: translate3d(0, 0, 0) scale(1); } 50% { transform: translate3d(34px, -28px, 0) scale(1.08); } }
        @keyframes authTrace { from { stroke-dashoffset: 700; } to { stroke-dashoffset: 0; } }
        .auth-rise { animation: authRise 720ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
        .auth-orb { animation: authOrb 18s ease-in-out infinite; }
        .auth-trace-path { stroke-dasharray: 700; animation: authTrace 2.8s ease-out 0.35s both; }
        .auth-input::placeholder { color: rgba(6, 78, 59, 0.35); }
        @media (prefers-reduced-motion: reduce) {
          .auth-rise, .auth-orb, .auth-trace-path { animation: none !important; }
        }
      `}</style>
      {/* LEFT — Brand panel */}
      <div
        className="relative hidden lg:flex flex-col justify-between p-12 xl:p-14 overflow-hidden"
        style={{
          background:
            'radial-gradient(900px 620px at 6% -8%, rgba(201,168,76,0.20) 0%, transparent 62%), radial-gradient(760px 560px at 108% 112%, rgba(13,122,95,0.55) 0%, transparent 58%), linear-gradient(165deg, #04382a 0%, #064e3b 52%, #02231a 100%)',
        }}
      >
        {/* fine gold grid, faded toward the edges */}
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.05] pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(rgba(201,168,76,0.7) 1px, transparent 1px), linear-gradient(90deg, rgba(201,168,76,0.7) 1px, transparent 1px)',
            backgroundSize: '64px 64px',
            maskImage: 'radial-gradient(circle at 28% 42%, #000 0%, transparent 76%)',
            WebkitMaskImage: 'radial-gradient(circle at 28% 42%, #000 0%, transparent 76%)',
          }}
        />
        <img src={christmasGarland.url} alt="" aria-hidden="true" className="auth-christmas-canopy" />
        {/* traceability path motif: farm -> quality -> finance -> export */}
        <svg
          aria-hidden
          className="absolute -right-12 top-[16%] w-[440px] h-[440px] opacity-[0.18] pointer-events-none"
          viewBox="0 0 400 400"
          fill="none"
        >
          <path
            className="auth-trace-path"
            d="M28 372 C 120 344, 96 232, 178 196 S 258 122, 306 72 L 372 24"
            stroke="#c9a84c"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          {[[28, 372], [178, 196], [306, 72], [372, 24]].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r={i === 3 ? 5 : 3.5} fill="#c9a84c" />
          ))}
        </svg>

        <div className="auth-rise relative z-10 flex items-center gap-4 pt-20">
          <div
            className="p-2.5 rounded-2xl"
            style={{
              background: 'rgba(245,240,224,0.07)',
              border: '1px solid rgba(201,168,76,0.32)',
              boxShadow: 'inset 0 1px 0 rgba(245,240,224,0.10)',
            }}
          >
            <img src={YEDA_LOGO_URL} alt="Great Agro Coffee" className="h-10 w-auto object-contain" />
          </div>
          <span className="text-sm uppercase tracking-[0.32em]" style={{ color: 'rgba(245,240,224,0.82)' }}>
            Great Agro Coffee
          </span>
        </div>

        <div className="relative z-10 max-w-lg">
          <p className="auth-christmas-eyebrow mb-4">Together this Christmas</p>
          <h2
            className="auth-rise text-6xl xl:text-7xl leading-[1.04] mb-6"
            style={{
              fontFamily: "'DM Serif Display', Georgia, serif",
              color: '#f5f0e0',
              letterSpacing: '-0.01em',
              animationDelay: '110ms',
            }}
          >
            A season of <em className="auth-christmas-gold">joy</em>, <br />
            a team to celebrate.
          </h2>
          <p
            className="auth-rise text-lg leading-relaxed max-w-md"
            style={{ color: 'rgba(245,240,224,0.82)', animationDelay: '220ms' }}
          >
            Wishing our Great Agro Coffee family a Merry Christmas and a bright New Year.
          </p>
        </div>

        <div className="relative z-10 grid grid-cols-2 gap-5 max-w-lg">
          {[
            ['Procurement', 'Suppliers, deliveries and contracts'],
            ['Quality', 'Assessments and analysis'],
            ['Finance', 'Payments and treasury'],
            ['Field & Store', 'Batches and traceability'],
          ].map(([t, d], i) => (
            <div
              key={t}
              className="auth-rise group relative overflow-hidden rounded-2xl p-5 transition-transform duration-300 hover:-translate-y-1"
              style={{
                background: 'linear-gradient(160deg, rgba(245,240,224,0.10) 0%, rgba(245,240,224,0.04) 100%)',
                border: '1px solid rgba(201,168,76,0.26)',
                boxShadow: 'inset 0 1px 0 rgba(245,240,224,0.08)',
                animationDelay: `${320 + i * 90}ms`,
              }}
            >
              <div
                aria-hidden
                className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                style={{
                  background: 'radial-gradient(120% 100% at 0% 0%, rgba(201,168,76,0.16) 0%, transparent 62%)',
                  boxShadow: 'inset 0 0 0 1px rgba(201,168,76,0.5)',
                }}
              />
              <span className="relative z-10 block h-px w-7 mb-3" style={{ background: 'rgba(201,168,76,0.75)' }} />
              <p className="relative z-10 text-2xl leading-none" style={{ fontFamily: "'DM Serif Display', Georgia, serif", color: '#e3c273' }}>{t}</p>
              <p className="relative z-10 text-xs mt-2 leading-relaxed" style={{ color: 'rgba(245,240,224,0.82)' }}>{d}</p>
            </div>
          ))}
        </div>

        <div className="auth-rise relative z-10 flex items-center gap-4 text-[10px] uppercase tracking-[0.3em]" style={{ color: 'rgba(245,240,224,0.55)', animationDelay: '640ms' }}>
          <span>EUDR Ready</span>
          <span className="h-px flex-1" style={{ background: 'linear-gradient(90deg, rgba(201,168,76,0.45) 0%, rgba(201,168,76,0.08) 100%)' }} />
          <span>Est. Uganda</span>
        </div>
      </div>

      {/* RIGHT — Form panel */}
      <div
        className="flex items-center justify-center p-6 sm:p-10 relative"
        style={{ background: 'radial-gradient(760px 520px at 50% 0%, rgba(201,168,76,0.12) 0%, transparent 62%), #f5f0e0' }}
      >
        <div
          aria-hidden
          className="absolute inset-y-0 left-0 w-px hidden lg:block pointer-events-none"
          style={{ background: 'linear-gradient(180deg, transparent 0%, rgba(201,168,76,0.5) 45%, transparent 100%)' }}
        />
        {isHoliday && holiday && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            {Array.from({ length: 12 }).map((_, i) => (
              <div
                key={i}
                className="absolute animate-fall opacity-30"
                style={{
                  left: `${Math.random() * 100}%`,
                  animationDuration: `${6 + Math.random() * 8}s`,
                  animationDelay: `${Math.random() * 5}s`,
                  fontSize: `${16 + Math.random() * 20}px`,
                }}
              >
                {holiday.emoji}
              </div>
            ))}
          </div>
        )}

        <div className="w-full max-w-md relative z-10">
          {/* Mobile-only brand header */}
          <div className="lg:hidden text-center mb-5">
            <div
              className="inline-flex p-3 rounded-2xl"
              style={{ background: '#064e3b', border: '1px solid rgba(201,168,76,0.35)', boxShadow: '0 14px 30px -16px rgba(6,78,59,0.6)' }}
            >
              <img src={YEDA_LOGO_URL} alt="Great Agro Coffee" className="h-12 w-auto object-contain" />
            </div>
          </div>

          <div className="auth-christmas-greeting auth-rise">
            <img src={christmasGarland.url} alt="Evergreen Christmas branches with red ribbons and gold ornaments" />
            <div>
              <p>Merry Christmas</p>
              <span>Warm wishes to our Great Agro Coffee family</span>
            </div>
          </div>

          <div className="mb-8 auth-rise">
            <div className="flex items-center gap-3 mb-3">
              <span className="h-px w-8" style={{ background: 'rgba(201,168,76,0.75)' }} />
              <p className="text-[10px] uppercase tracking-[0.32em]" style={{ color: '#0d7a5f' }}>
                Sign in
              </p>
            </div>
            <h1
              className="text-4xl sm:text-5xl mb-3"
              style={{ fontFamily: "'DM Serif Display', Georgia, serif", color: '#064e3b', letterSpacing: '-0.01em', lineHeight: 1.08 }}
            >
              Great Agro Coffee — Staff Sign In
            </h1>
            <p style={{ color: 'rgba(6,78,59,0.65)' }}>Enter your credentials to access your workspace.</p>
          </div>

          {isHoliday && holiday && (
            <div className="mb-6 p-3 rounded-xl text-center" style={{ background: 'rgba(201,168,76,0.15)', border: '1px solid rgba(201,168,76,0.4)', color: '#064e3b' }}>
              <p className="text-sm font-medium">{holiday.emoji} {holiday.greeting_title}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5 auth-rise" style={{ animationDelay: '140ms' }}>
            <div
              className="rounded-3xl p-6 space-y-5"
              style={{
                background: '#fffdf7',
                border: '1px solid rgba(6,78,59,0.10)',
                boxShadow: '0 26px 54px -30px rgba(6,78,59,0.40)',
              }}
            >
              <div className="space-y-2">
                <label htmlFor="email" className="text-[11px] uppercase tracking-[0.18em] font-medium" style={{ color: 'rgba(6,78,59,0.75)' }}>
                  Email
                </label>
                <div className="relative">
                  <span
                    aria-hidden
                    className="absolute left-3 top-1/2 -translate-y-1/2 grid place-items-center h-7 w-7 rounded-lg pointer-events-none"
                    style={{ background: focusedField === 'email' ? 'rgba(201,168,76,0.16)' : 'rgba(13,122,95,0.10)' }}
                  >
                    <Mail className="h-4 w-4" style={{ color: '#0d7a5f' }} />
                  </span>
                  <input
                    id="email"
                    type="email"
                    placeholder="you@greatagrocoffee.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onFocus={() => setFocusedField('email')}
                    onBlur={() => setFocusedField(null)}

                    required
                    disabled={loading}
                    className="auth-input w-full h-12 pl-12 pr-4 rounded-xl outline-none transition-all duration-200"
                    style={{
                      background: '#ffffff',
                      border: `1px solid ${focusedField === 'email' ? 'rgba(201,168,76,0.75)' : 'rgba(6,78,59,0.14)'}`,
                      boxShadow: focusedField === 'email' ? '0 0 0 3px rgba(201,168,76,0.16)' : 'none',
                      color: '#064e3b',
                      fontFamily: "'Fira Sans', system-ui, sans-serif",
                    }}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="password" className="text-[11px] uppercase tracking-[0.18em] font-medium" style={{ color: 'rgba(6,78,59,0.75)' }}>
                    Password
                  </label>
                  <button
                    type="button"
                    className="text-xs font-medium hover:underline"
                    style={{ color: '#0d7a5f' }}
                    onClick={() => setShowForgotPassword(true)}
                  >
                    Forgot?
                  </button>
                </div>
                <div className="relative">
                  <span
                    aria-hidden
                    className="absolute left-3 top-1/2 -translate-y-1/2 grid place-items-center h-7 w-7 rounded-lg pointer-events-none"
                    style={{ background: focusedField === 'password' ? 'rgba(201,168,76,0.16)' : 'rgba(13,122,95,0.10)' }}
                  >
                    <Lock className="h-4 w-4" style={{ color: '#0d7a5f' }} />
                  </span>
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onFocus={() => setFocusedField('password')}
                    onBlur={() => setFocusedField(null)}

                    required
                    disabled={loading}
                    className="auth-input w-full h-12 pl-12 pr-11 rounded-xl outline-none transition-all duration-200"
                    style={{
                      background: '#ffffff',
                      border: `1px solid ${focusedField === 'password' ? 'rgba(201,168,76,0.75)' : 'rgba(6,78,59,0.14)'}`,
                      boxShadow: focusedField === 'password' ? '0 0 0 3px rgba(201,168,76,0.16)' : 'none',
                      color: '#064e3b',
                      fontFamily: "'Fira Sans', system-ui, sans-serif",
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-4 top-1/2 -translate-y-1/2"
                    style={{ color: '#0d7a5f' }}
                    tabIndex={-1}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

            {error && (
              <div
                className="flex items-start gap-2 p-3 rounded-xl text-sm"
                style={{ background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.25)', color: '#991b1b' }}
              >
                <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {loading && !error && (
              <div
                className="flex items-center gap-2 p-3 rounded-xl text-sm"
                style={{ background: 'rgba(13,122,95,0.10)', border: '1px solid rgba(13,122,95,0.28)', color: '#064e3b' }}
              >
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {window.location.search.includes('login_token') ? 'Processing automatic login…' : 'Signing you in…'}
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 rounded-xl font-medium transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-14px_rgba(201,168,76,0.6)] disabled:opacity-60 disabled:translate-y-0 flex items-center justify-center gap-2"
              style={{
                background: 'linear-gradient(135deg, #064e3b 0%, #0d7a5f 100%)',
                color: '#f5f0e0',
                fontFamily: "'Fira Sans', system-ui, sans-serif",
                boxShadow: '0 12px 28px -12px rgba(6,78,59,0.55)',
              }}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in…
                </>
              ) : (
                'Sign in'
              )}
            </button>
            </div>

            {/* Divider */}
            <div className="flex items-center gap-3 py-1">
              <div className="flex-1 h-px" style={{ background: 'linear-gradient(90deg, transparent, rgba(6,78,59,0.22))' }} />
              <span className="text-[10px] uppercase tracking-[0.28em]" style={{ color: 'rgba(6,78,59,0.5)' }}>
                or
              </span>
              <div className="flex-1 h-px" style={{ background: 'linear-gradient(90deg, rgba(6,78,59,0.22), transparent)' }} />
            </div>

            {/* Microsoft company account sign-in (in addition to passwords); shown only once the provider is enabled */}
            {microsoftEnabled && <button
              type="button"
              disabled={loading}
              onClick={async () => {
                const { error } = await supabase.auth.signInWithOAuth({ provider: 'azure', options: { scopes: 'email openid profile', redirectTo: `${window.location.origin}/` } });
                if (error) toast({ title: 'Microsoft sign-in unavailable', description: 'Please use your email and password for now.', variant: 'destructive' });
              }}
              className="w-full h-12 rounded-xl font-medium transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_30px_-18px_rgba(6,78,59,0.55)] disabled:opacity-60 flex items-center justify-center gap-2"
              style={{ background: '#ffffff', color: '#064e3b', border: '1px solid rgba(6,78,59,0.16)', fontFamily: "'Fira Sans', system-ui, sans-serif" }}
            >
              <svg viewBox="0 0 21 21" className="h-4 w-4" aria-hidden="true"><rect x="1" y="1" width="9" height="9" fill="#f25022"/><rect x="11" y="1" width="9" height="9" fill="#7fba00"/><rect x="1" y="11" width="9" height="9" fill="#00a4ef"/><rect x="11" y="11" width="9" height="9" fill="#ffb900"/></svg>
              Sign in with Microsoft
            </button>}

            {/* Face ID sign-in */}
            <button
              type="button"
              onClick={openFaceLogin}
              disabled={loading}
              className="w-full h-12 rounded-xl font-medium transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_30px_-18px_rgba(6,78,59,0.55)] disabled:opacity-60 flex items-center justify-center gap-2"
              style={{
                background: '#ffffff',
                color: '#064e3b',
                border: '1px solid rgba(6,78,59,0.16)',
                fontFamily: "'Fira Sans', system-ui, sans-serif",
              }}
            >
              <ScanFace className="h-5 w-5" style={{ color: '#0d7a5f' }} />
              Sign in with Face ID
            </button>

            {/* Fingerprint sign-in */}
            <button
              type="button"
              onClick={handleFingerprintLogin}
              disabled={loading || fingerBusy}
              className="w-full h-12 rounded-xl font-medium transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_30px_-18px_rgba(6,78,59,0.55)] disabled:opacity-60 flex items-center justify-center gap-2"
              style={{
                background: '#ffffff',
                color: '#064e3b',
                border: '1px solid rgba(6,78,59,0.16)',
                fontFamily: "'Fira Sans', system-ui, sans-serif",
              }}
            >
              {fingerBusy ? (
                <Loader2 className="h-5 w-5 animate-spin" style={{ color: '#0d7a5f' }} />
              ) : (
                <Fingerprint className="h-5 w-5" style={{ color: '#0d7a5f' }} />
              )}
              {fingerBusy ? 'Waiting for fingerprint…' : 'Sign in with fingerprint'}
            </button>
            {fingerError && (
              <p className="text-[11px] text-center" style={{ color: '#b91c1c' }}>
                {fingerError}
              </p>
            )}
            <p className="text-[11px] text-center leading-relaxed" style={{ color: 'rgba(6,78,59,0.68)' }}>
              Enrol your face or fingerprint once in Settings → Profile, then sign in instantly
              without a password. Enter your email above before using fingerprint.
            </p>
          </form>

          {/* IT support — minimal footer */}
          <div className="mt-10 pt-6 auth-rise" style={{ borderTop: '1px solid rgba(6,78,59,0.12)', animationDelay: '420ms' }}>
            <p className="text-[10px] uppercase tracking-[0.3em] mb-3" style={{ color: 'rgba(6,78,59,0.5)' }}>
              Need help?
            </p>
            <div className="grid gap-2.5 text-sm" style={{ color: 'rgba(6,78,59,0.8)' }}>
              <a href="tel:+256393001626" className="flex items-center gap-2.5 hover:underline whitespace-nowrap">
                <span aria-hidden className="grid place-items-center h-6 w-6 rounded-md shrink-0" style={{ background: 'rgba(201,168,76,0.16)' }}>
                  <Phone className="h-3.5 w-3.5" style={{ color: '#a8842f' }} />
                </span>
                <span>+256 393 001 626</span>
                <span className="text-xs" style={{ color: 'rgba(6,78,59,0.5)' }}>· Main</span>
              </a>
              <a href="tel:+256393101103" className="flex items-center gap-2.5 hover:underline whitespace-nowrap">
                <span aria-hidden className="grid place-items-center h-6 w-6 rounded-md shrink-0" style={{ background: 'rgba(201,168,76,0.16)' }}>
                  <Phone className="h-3.5 w-3.5" style={{ color: '#a8842f' }} />
                </span>
                <span>+256 393 101 103</span>
                <span className="text-xs" style={{ color: 'rgba(6,78,59,0.5)' }}>· Operations</span>
              </a>
              <a href="mailto:it.support@greatagrocoffee.com" className="flex items-center gap-2.5 hover:underline break-all">
                <span aria-hidden className="grid place-items-center h-6 w-6 rounded-md shrink-0" style={{ background: 'rgba(201,168,76,0.16)' }}>
                  <Mail className="h-3.5 w-3.5" style={{ color: '#a8842f' }} />
                </span>
                <span>it.support@greatagrocoffee.com</span>
              </a>
            </div>
            <p className="text-xs mt-3" style={{ color: 'rgba(6,78,59,0.45)' }}>
              New employees: accounts are created by your administrator.
            </p>
            <div className="mt-4 pt-3 text-xs" style={{ borderTop: '1px dashed rgba(6,78,59,0.14)', color: 'rgba(6,78,59,0.6)' }}>
              <span className="uppercase tracking-[0.28em]" style={{ fontSize: '10px', color: 'rgba(6,78,59,0.45)' }}>Customers & partners</span>
              <div className="mt-2 grid gap-1.5">
                <a href="/support" className="flex items-center gap-2.5 hover:underline font-medium" style={{ color: 'rgba(6,78,59,0.85)' }}>
                  <span aria-hidden className="grid place-items-center h-6 w-6 rounded-md shrink-0" style={{ background: 'rgba(201,168,76,0.16)' }}>
                    <Mail className="h-3.5 w-3.5" style={{ color: '#a8842f' }} />
                  </span>
                  Contact customer support
                </a>
                <a href="mailto:support@greatpearlcoffee.com" className="hover:underline break-all pl-8.5" style={{ color: 'rgba(6,78,59,0.7)' }}>
                  support@greatpearlcoffee.com
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      <PasswordChangeModal
        open={showPasswordChange}
        onPasswordChanged={handlePasswordChangeComplete}
      />

      {/* Face ID Sign-in Dialog */}
      {showFaceLogin && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-md relative">
            <button
              type="button"
              onClick={() => { if (!faceBusy) setShowFaceLogin(false); }}
              className="absolute right-3 top-3 rounded-full p-1.5 hover:bg-muted transition-colors"
              aria-label="Close"
              disabled={faceBusy}
            >
              <X className="h-4 w-4" />
            </button>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ScanFace className="h-5 w-5" style={{ color: '#0d7a5f' }} />
                Sign in with Face ID
              </CardTitle>
              <CardDescription>
                Just look at the camera. We'll automatically recognize you and sign you in —
                no email or password needed.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {faceError && (
                <div
                  className="flex items-start gap-2 p-3 rounded-md text-xs"
                  style={{ background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.25)', color: '#991b1b' }}
                >
                  <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                  <span>{faceError}</span>
                </div>
              )}

              <FaceCapture
                onCapture={handleFaceCapture}
                actionLabel="Scan my face & sign me in"
                busy={faceBusy}
                verified={faceVerified}
                autoScan
              />

              <p className="text-[11px] text-muted-foreground text-center">
                Haven't registered your face yet? Sign in with your password once and set it up
                under <strong>Settings → Profile</strong>.
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Forgot Password Dialog */}
      {showForgotPassword && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-5 w-5" />
                Reset Password
              </CardTitle>
              <CardDescription>
                Enter your email and we'll send you a temporary password. You'll be required to set a new password right after logging in.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {forgotSent ? (
                <div className="text-center space-y-3">
                  <div className="flex justify-center">
                    <div className="p-3 bg-green-100 rounded-full">
                      <Mail className="h-6 w-6 text-green-600" />
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    A temporary password has been sent to <strong>{forgotEmail}</strong>. Check your inbox (and spam folder), then sign in — you'll be asked to set a new password right away. If a phone number is on file, you'll also get an SMS telling you to check your email.
                  </p>
                  <Button variant="outline" className="w-full" onClick={() => { setShowForgotPassword(false); setForgotSent(false); setForgotEmail(''); }}>
                    Back to Login
                  </Button>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="forgot-email">Email Address</Label>
                    <Input
                      id="forgot-email"
                      type="email"
                      placeholder="Enter your email"
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      disabled={forgotLoading}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" className="flex-1" onClick={() => { setShowForgotPassword(false); setForgotEmail(''); }}>
                      Cancel
                    </Button>
                    <Button
                      className="flex-1"
                      disabled={forgotLoading || !forgotEmail}
                      onClick={async () => {
                        setForgotLoading(true);
                        try {
                          const { data, error } = await supabase.functions.invoke('forgot-password-temp', {
                            body: { email: forgotEmail.trim().toLowerCase() }
                          });
                          if (error || (data && data.ok === false)) {
                            const msg = (data && data.error) || error?.message || 'Failed to send reset email';
                            toast({ title: "Error", description: msg, variant: "destructive" });
                          } else {
                            setForgotSent(true);
                          }
                        } catch (e: any) {
                          toast({ title: "Error", description: e?.message || "Failed to send reset email", variant: "destructive" });
                        } finally {
                          setForgotLoading(false);
                        }
                      }}
                    >
                      {forgotLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send Temporary Password'}
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};

export default Auth;
