import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import gifts from '@/assets/christmas-gifts.png';
import garland from '@/assets/christmas-garland.png.asset.json';
import { useChristmasGift } from '@/hooks/useChristmasGift';
import { christmasGiftDateReached } from '@/lib/christmasGiftRules';
import { Gift, LockKeyhole, CheckCircle2 } from 'lucide-react';

const STORAGE_KEY = 'christmas-gift-card-2026-v1';
const DIRECTIVE_KEY = 'off-season-directive-dec2026-v1';
const EXPIRES_AT = new Date('2027-01-06T21:00:00Z').getTime();
const LIGHTS = ['bg-secondary', 'bg-destructive', 'bg-accent'];

export const ChristmasGiftCardPopup = () => {
  const { user, employee } = useAuth();
  const [open, setOpen] = useState(false);
  const { award, error, busy, claim } = useChristmasGift();
  const [dateOpen, setDateOpen] = useState(christmasGiftDateReached(new Date()));
  const dismissalKey = `${STORAGE_KEY}:${user?.id}${award && dateOpen ? `:gift:${award.id}` : ''}`;

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener('open-christmas-gift', show);
    const timer = window.setInterval(() => setDateOpen(christmasGiftDateReached(new Date())), 30000);
    return () => { window.removeEventListener('open-christmas-gift', show); window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!user?.id || Date.now() > EXPIRES_AT) return;
    // Wait until the management directive has been acknowledged so pop-ups never stack.
    const id = window.setInterval(() => {
      setDateOpen(christmasGiftDateReached(new Date()));
      if (localStorage.getItem(dismissalKey)) return;
      if (localStorage.getItem(`${DIRECTIVE_KEY}:${user.id}`) || Date.now() > new Date('2026-12-31T21:00:00Z').getTime()) {
        window.clearInterval(id);
        setOpen(true);
      }
    }, 2500);
    return () => window.clearInterval(id);
  }, [user?.id, dismissalKey]);

  const dismiss = () => {
    if (user?.id) localStorage.setItem(dismissalKey, '1');
    setOpen(false);
  };

  const firstName = (employee?.name || '').split(' ')[0] || 'Team Member';

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) dismiss(); }}>
      <DialogContent className="w-[calc(100%-2rem)] sm:max-w-[480px] max-h-[calc(100dvh-2rem)] p-0 overflow-x-hidden overflow-y-auto border-2 border-secondary bg-primary text-primary-foreground data-[state=open]:animate-none data-[state=closed]:animate-none">
        <style>{`@keyframes gc-twinkle{0%,100%{opacity:.35;transform:scale(.85)}50%{opacity:1;transform:scale(1.15)}}
@keyframes gc-snow{0%{transform:translateY(-10px);opacity:0}15%{opacity:.9}100%{transform:translateY(520px);opacity:0}}
@keyframes gc-rise{0%{opacity:0;transform:translateY(16px)}100%{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.gift-motion{animation:none!important}}`}</style>
        <div className="relative overflow-hidden bg-primary">
          {Array.from({ length: 18 }).map((_, i) => (
            <span key={i} className="gift-motion pointer-events-none absolute top-0 h-1.5 w-1.5 rounded-full bg-primary-foreground/80"
              style={{ left: `${(i * 37) % 100}%`, animation: `gc-snow ${6 + (i % 5)}s linear ${i * 0.4}s infinite` }} />
          ))}
          <img src={garland.url} alt="" className="w-full h-14 object-cover object-top" />
          <div className="absolute top-9 left-0 right-0 flex justify-around px-4">
            {Array.from({ length: 12 }, (_, i) => (
              <span key={i} className={`gift-motion h-2.5 w-2.5 rounded-full shadow-lg ${LIGHTS[i % LIGHTS.length]}`}
                style={{ animation: `gc-twinkle 1.6s ease-in-out ${i * 0.15}s infinite` }} />
            ))}
          </div>
          <div className="gift-motion relative px-5 pt-4 pb-2 text-center" style={{ animation: 'gc-rise .8s ease-out both' }}>
            <p className="text-[11px] uppercase text-secondary">Season's Gift Card 2026</p>
            <DialogTitle className="mt-2 text-3xl text-primary-foreground font-serif">
              Dear {firstName},
            </DialogTitle>
            <DialogDescription className="mt-3 text-sm leading-relaxed text-primary-foreground/90">
              Thank you for every bag weighed, every record kept and every task completed this year.
              Great Agro Coffee grew because of you. We wish you and your family a joyful Christmas Season
              and a prosperous New Year 2027.
            </DialogDescription>
            <p className="mt-4 text-sm italic text-secondary font-serif">
              With gratitude, Management
            </p>
          </div>
          <Button variant="ghost" aria-label="Open my Christmas gift" onClick={claim} disabled={busy || !dateOpen || award?.status !== 'ready'} className="h-auto w-full p-0 hover:bg-primary/90 disabled:opacity-100">
            <img src={gifts} alt="Christmas gift boxes" className="mx-auto h-36 max-w-full object-contain" />
          </Button>
          <div className="px-5 pb-4 text-center space-y-2">
            {award?.status === 'paid' ? <><p className="font-semibold flex justify-center items-center gap-2"><CheckCircle2 className="h-5 w-5" />UGX {award.amount.toLocaleString()} credited to your wallet</p><p className="text-[10px] break-all">{award.reference}</p></> : <>
              <p className="text-sm flex justify-center items-center gap-2">{dateOpen ? <Gift className="h-4 w-4" /> : <LockKeyhole className="h-4 w-4" />}{!dateOpen ? 'Your gift opens on 18 December' : award?.status === 'ready' ? 'Your Christmas gift is ready' : 'Awaiting management assessment and approval'}</p>
              {dateOpen && award?.status === 'ready' && <Button variant="secondary" onClick={claim} disabled={busy}>{busy ? 'Opening…' : 'Open my gift'}</Button>}
            </>}
            {error && <p role="alert" className="text-sm text-primary-foreground">{error}</p>}
          </div>
          <div className="relative border-t border-secondary/40 px-5 py-4 flex items-center justify-between gap-3">
            <span className="text-[11px] text-primary-foreground/80">Great Agro Coffee · Kasese, Uganda</span>
            <Button variant="secondary" onClick={dismiss} className="font-semibold">
              Thank you
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ChristmasGiftCardPopup;
