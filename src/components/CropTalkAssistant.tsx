import { useRef, useState } from 'react';
import { Mic, MicOff, Send, X } from 'lucide-react';
import { auth } from '../lib/firebase.ts';
import { I18N } from '../lib/i18n.ts';
import type { AppView, LanguageCode, UserProfile } from '../lib/types.ts';
import type { ListingDraftPrefill } from './ListingFormModal.tsx';

interface CropTalkResponse {
  reply: string;
  intent: string;
  requiresConfirmation: boolean;
  suggestedRoute: AppView;
  listingDraft?: ListingDraftPrefill;
  missingQuestions: string[];
}

interface CropTalkAssistantProps {
  language: LanguageCode;
  user: UserProfile | null;
  openAuctionCount: number;
  unreadNotifications: number;
  dealsCount?: number;
  inventoryCount?: number;
  onNavigate: (view: AppView) => void;
  onPrefillListing: (draft: ListingDraftPrefill) => void;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function CropTalkAssistant({
  language,
  user,
  openAuctionCount,
  unreadNotifications,
  dealsCount = 0,
  inventoryCount = 0,
  onNavigate,
  onPrefillListing,
}: CropTalkAssistantProps) {
  const t = I18N[language].cropTalk;
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastResult, setLastResult] = useState<CropTalkResponse | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  const toggleVoice = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('Voice input is not supported in this browser. Please type your request below.');
      return;
    }

    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }

    setError('');
    const rec = new SpeechRec();
    rec.lang =
      language === 'mr'
        ? 'mr-IN'
        : language === 'hi'
        ? 'hi-IN'
        : language === 'kn'
        ? 'kn-IN'
        : 'en-IN';
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const transcript = ev.results[0]?.[0]?.transcript || '';
      if (transcript) setInput(transcript);
    };
    rec.onerror = () => {
      setListening(false);
      setError('Microphone capture stopped. Please retry or type manually.');
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  const sendMessage = async (text: string) => {
    if (!text.trim()) return;
    setLoading(true);
    setError('');
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setError('Please sign in first to use Crop Talk assistant.');
        return;
      }
      const res = await fetch('/api/crop-talk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: text.trim(),
          language,
          role: user?.activeRole ?? 'farmer',
          userDistrict: user?.district ?? '',
          activeAuctionCount: openAuctionCount,
          unreadNotifications,
          dealsCount,
          inventoryCount,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Crop Talk could not complete the request.');
        return;
      }
      setLastResult(data as CropTalkResponse);
    } catch {
      setError('Unable to reach Crop Talk server right now. Check connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmAction = () => {
    if (!lastResult) return;
    if (lastResult.intent === 'create_listing' && lastResult.listingDraft) {
      onPrefillListing(lastResult.listingDraft);
      setOpen(false);
      return;
    }
    onNavigate(lastResult.suggestedRoute);
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 bg-forest-900 text-cream-50 text-sm font-medium rounded-full shadow-lg border border-gold-500/40 hover:bg-forest-950 transition-colors cursor-pointer"
        aria-label={t.title}
      >
        <Mic className="w-4 h-4 text-gold-500" />
        <span className="whitespace-nowrap">{I18N[language].actions.openCropTalk}</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-forest-950/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-cream-200 rounded-t-2xl sm:rounded-xl w-full max-w-lg overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-cream-200 bg-cream-50">
              <div>
                <h3 className="text-base font-semibold text-forest-950">{t.title}</h3>
                <p className="text-xs text-ink-500">
                  English · Hindi · Marathi · Kannada · Explicit confirmation required before every action
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Crop Talk"
                className="p-2 text-ink-500 hover:text-forest-950 rounded-lg hover:bg-cream-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[65vh] overflow-y-auto">
              <button
                type="button"
                onClick={() => setInput(t.samplePrompt)}
                className="w-full text-left text-xs text-forest-800 bg-forest-50 border border-forest-100 rounded-lg px-3 py-2.5 hover:bg-forest-100 cursor-pointer"
              >
                Example: {t.samplePrompt}
              </button>

              {error && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5">
                  {error}
                </div>
              )}

              {lastResult && (
                <div className="bg-cream-50 border border-cream-200 rounded-xl p-4 space-y-3 text-sm">
                  <p className="text-ink-900 leading-relaxed">{lastResult.reply}</p>

                  {lastResult.listingDraft && lastResult.intent === 'create_listing' && (
                    <div className="text-xs text-ink-700 border-t border-cream-200 pt-2.5 space-y-1">
                      <div className="font-semibold text-forest-950">Extracted Listing Draft (Not Published Yet)</div>
                      <div>
                        {lastResult.listingDraft.commodity || 'Crop'}
                        {lastResult.listingDraft.quantityValue ? ` · ${lastResult.listingDraft.quantityValue} ${lastResult.listingDraft.quantityUnit || 'quintal'}` : ''}
                        {lastResult.listingDraft.expectedTotalInr ? ` · ₹${lastResult.listingDraft.expectedTotalInr.toLocaleString('en-IN')}` : ''}
                      </div>
                    </div>
                  )}

                  {lastResult.missingQuestions.length > 0 && (
                    <div className="text-xs text-ink-500 border-t border-cream-200 pt-2.5 space-y-1">
                      <div className="font-medium text-ink-700">Details to confirm before publishing:</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {lastResult.missingQuestions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={handleConfirmAction}
                      className="px-4 py-2 text-xs font-medium bg-forest-800 text-cream-50 rounded-lg hover:bg-forest-900 cursor-pointer"
                    >
                      {lastResult.intent === 'create_listing'
                        ? 'Open Form & Prefill Draft'
                        : t.confirmAction}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
              className="p-4 border-t border-cream-200 flex items-center gap-2 bg-white"
            >
              <button
                type="button"
                onClick={toggleVoice}
                aria-label={listening ? 'Stop microphone' : 'Start microphone'}
                className={`p-2.5 rounded-lg border shrink-0 cursor-pointer ${
                  listening
                    ? 'bg-red-50 border-red-300 text-red-700'
                    : 'bg-cream-50 border-cream-300 text-forest-900 hover:bg-cream-100'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t.placeholder}
                className="flex-1 min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-forest-700"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="p-2.5 bg-forest-800 text-cream-50 rounded-lg hover:bg-forest-900 disabled:opacity-50 shrink-0 cursor-pointer"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
