import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import gifts from '@/assets/christmas-gifts.png';
import garland from '@/assets/christmas-garland.png.asset.json';

const STORAGE_KEY = 'christmas-gift-card-2026-v1';
const DIRECTIVE_KEY = 'off-season-directive-dec2026-v1';
const EXPIRES_AT = new Date('2027-01-06T21:00:00Z').getTime();
const LIGHTS = ['#f5c542', '#e5484d', '#3ddc97', '#f5c542', '#e5484d', '#3ddc97', '#f5c542', '#e5484d', '#3ddc97', '#f5c542', '#e5484d', '#3ddc97'];

export const ChristmasGiftCardPopup = () => {
  const { user, employee } = useAuth();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!user?.id || Date.now() > EXPIRES_AT) return;
    if (localStorage.getItem(`${STORAGE_KEY}:${user.id}`)) return;
    // Wait until the management directive has been acknowledged so pop-ups never stack.
    const id = window.setInterval(() => {
      if (localStorage.getItem(`${DIRECTIVE_KEY}:${user.id}`) || Date.now() > new Date('2026-12-31T21:00:00Z').getTime()) {
        window.clearInterval(id);
        setOpen(true);
      }
    }, 2500);
    return () => window.clearInterval(id);
  }, [user?.id]);

  const dismiss = () => {
    if (user?.id) localStorage.setItem(`${STORAGE_KEY}:${user.id}`, '1');
    setOpen(false);
  };

  const firstName = (employee?.name || '').split(' ')[0] || 'Team Member';

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) dismiss(); }}>
      <DialogContent className="sm:max-w-[480px] p-0 overflow-hidden border-2 border-amber-400/70 bg-emerald-950 text-emerald-50">
        <style>{`@keyframes gc-twinkle{0%,100%{opacity:.35;transform:scale(.85)}50%{opacity:1;transform:scale(1.15)}}
@keyframes gc-snow{0%{transform:translateY(-10px);opacity:0}15%{opacity:.9}100%{transform:translateY(520px);opacity:0}}
@keyframes gc-rise{0%{opacity:0;transform:translateY(16px)}100%{opacity:1;transform:none}}`}</style>
        <div className="relative overflow-hidden" style={{ background: 'radial-gradient(circle at 50% 0%, #14532d 0%, #052e16 70%)' }}>
          {Array.from({ length: 18 }).map((_, i) => (
            <span key={i} className="pointer-events-none absolute top-0 h-1.5 w-1.5 rounded-full bg-white/80"
              style={{ left: `${(i * 37) % 100}%`, animation: `gc-snow ${6 + (i % 5)}s linear ${i * 0.4}s infinite` }} />
          ))}
          <img src={garland.url} alt="" className="w-full h-14 object-cover object-top" />
          <div className="absolute top-9 left-0 right-0 flex justify-around px-4">
            {LIGHTS.map((c, i) => (
              <span key={i} className="h-2.5 w-2.5 rounded-full"
                style={{ background: c, boxShadow: `0 0 12px 3px ${c}`, animation: `gc-twinkle 1.6s ease-in-out ${i * 0.15}s infinite` }} />
            ))}
          </div>
          <div className="relative px-7 pt-4 pb-2 text-center" style={{ animation: 'gc-rise .8s ease-out both' }}>
            <p className="text-[11px] uppercase tracking-[0.3em] text-amber-300">Season's Gift Card 2026</p>
            <DialogTitle className="mt-2 text-3xl text-white" style={{ fontFamily: '"DM Serif Display", serif' }}>
              Dear {firstName},
            </DialogTitle>
            <DialogDescription className="mt-3 text-sm leading-relaxed text-emerald-100">
              Thank you for every bag weighed, every record kept and every task completed this year.
              Great Agro Coffee grew because of you. We wish you and your family a joyful Christmas Season
              and a prosperous New Year 2027.
            </DialogDescription>
            <p className="mt-4 text-sm italic text-amber-200" style={{ fontFamily: '"DM Serif Display", serif' }}>
              With gratitude, Management
            </p>
          </div>
          <img src={gifts} alt="Christmas gift boxes" className="mx-auto -mb-2 h-36 object-contain drop-shadow-[0_0_25px_rgba(245,197,66,0.45)]" />
          <div className="relative bg-emerald-950/90 border-t border-amber-400/40 px-6 py-4 flex items-center justify-between gap-3">
            <span className="text-[11px] text-emerald-200/80">Great Agro Coffee · Kasese, Uganda</span>
            <Button onClick={dismiss} className="bg-amber-400 text-emerald-950 hover:bg-amber-300 font-semibold">
              Thank you
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ChristmasGiftCardPopup;
