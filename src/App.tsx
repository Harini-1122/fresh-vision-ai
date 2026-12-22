import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { ArchitectureView } from './components/ArchitectureView';
import { EvaluationView } from './components/EvaluationView';
import { InspectView } from './components/InspectView';
import { TrainingView } from './components/TrainingView';
import { ValidationView } from './components/ValidationView';
import { auth, googleProvider, testConnection } from './firebase';
import {
  clearInspectionsFromFirestore,
  deleteInspectionFromFirestore,
  listUserInspections,
  saveInspectionToFirestore,
  syncUserProfile,
  updateInspectionNotesInFirestore,
} from './services/firestoreInspections';
import type { InspectionRecord, NavTab } from './types/inspection';

const STORAGE_KEY = 'freshvision_inspection_history_v1';
const MAX_HISTORY_RECORDS = 40;

const NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'inspect', label: 'Inspect' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'training', label: 'Training' },
  { id: 'evaluation', label: 'Evaluation' },
  { id: 'validation', label: 'Validation' },
];

function loadSavedHistory(): InspectionRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as InspectionRecord[]) : [];
  } catch {
    return [];
  }
}

function mergeRecords(
  cloud: InspectionRecord[],
  local: InspectionRecord[]
): InspectionRecord[] {
  const localById = new Map(local.map((item) => [item.id, item]));
  const merged = cloud.map((c) => {
    const cached = localById.get(c.id);
    return {
      ...c,
      imageUrl: c.imageUrl || cached?.imageUrl || '',
      thumbnailDataUrl: c.thumbnailDataUrl || cached?.thumbnailDataUrl || '',
    };
  });

  const cloudIds = new Set(cloud.map((c) => c.id));
  const localOnly = local.filter((item) => !cloudIds.has(item.id));
  return [...localOnly, ...merged]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, MAX_HISTORY_RECORDS);
}

function extractReadableError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.toLowerCase().includes('quota exceeded')) {
    return 'Firestore daily free-tier quota exceeded. Records remain saved locally until quota resets at midnight Pacific.';
  }
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed.error) return parsed.error;
  } catch {
    // Plain message fallback
  }
  return raw;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('inspect');
  const [records, setRecords] = useState<InspectionRecord[]>(() => loadSavedHistory());
  const [activeRecordId, setActiveRecordId] = useState<string | null>(
    () => loadSavedHistory()[0]?.id ?? null
  );

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const noteTimersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    void testConnection();
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return () => {
      unsubscribe();
      noteTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      noteTimersRef.current.clear();
    };
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    setIsSyncing(true);
    setSyncError(null);

    (async () => {
      try {
        await syncUserProfile(user);
        const cloudRecords = await listUserInspections(user.uid);
        if (cancelled) return;
        setRecords((prev) => {
          const next = mergeRecords(cloudRecords, prev);
          if (next.length > 0) {
            setActiveRecordId((curr) => curr ?? next[0].id);
          }
          return next;
        });
      } catch (err) {
        if (!cancelled) {
          setSyncError(extractReadableError(err));
        }
      } finally {
        if (!cancelled) {
          setIsSyncing(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records.slice(0, MAX_HISTORY_RECORDS)));
    } catch {
      // Storage quota full — keep in-memory state active
    }
  }, [records]);

  const activeRecord = records.find((r) => r.id === activeRecordId) ?? records[0] ?? null;

  async function handleSignIn() {
    setSyncError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        setSyncError('Sign-in popup was blocked by your browser. Allow popups for this site and try again.');
        return;
      }
      if (code === 'auth/unauthorized-domain') {
        setSyncError('This preview domain is not authorized for Google Sign-In in Firebase Auth settings.');
        return;
      }
      setSyncError(extractReadableError(err));
    }
  }

  async function handleSignOut() {
    setSyncError(null);
    noteTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    noteTimersRef.current.clear();
    try {
      await signOut(auth);
    } catch (err) {
      setSyncError(extractReadableError(err));
    }
  }

  function handleAddRecord(record: InspectionRecord) {
    setRecords((prev) => [record, ...prev].slice(0, MAX_HISTORY_RECORDS));
    setActiveRecordId(record.id);

    if (user && user.emailVerified) {
      setIsSyncing(true);
      setSyncError(null);
      void saveInspectionToFirestore(user.uid, record)
        .then(() => {
          setRecords((prev) =>
            prev.map((r) => (r.id === record.id ? { ...r, syncedToCloud: true } : r))
          );
        })
        .catch((err) => {
          setSyncError(extractReadableError(err));
        })
        .finally(() => {
          setIsSyncing(false);
        });
    }
  }

  function handleUpdateNotes(id: string, notes: string) {
    const target = records.find((r) => r.id === id);
    setRecords((prev) => prev.map((r) => (r.id === id ? { ...r, notes } : r)));

    if (!user || !user.emailVerified || !target?.syncedToCloud) return;
    const existingTimer = noteTimersRef.current.get(id);
    if (existingTimer) {
      window.clearTimeout(existingTimer);
    }
    // Debounce writes so typing notes does not consume excessive Firestore write units
    const timerId = window.setTimeout(() => {
      noteTimersRef.current.delete(id);
      if (!auth.currentUser) return;
      void updateInspectionNotesInFirestore(id, notes).catch((err) => {
        setSyncError(extractReadableError(err));
      });
    }, 1200);
    noteTimersRef.current.set(id, timerId);
  }

  function handleDeleteRecord(id: string) {
    const pendingTimer = noteTimersRef.current.get(id);
    if (pendingTimer) {
      window.clearTimeout(pendingTimer);
      noteTimersRef.current.delete(id);
    }

    const target = records.find((r) => r.id === id);
    setRecords((prev) => {
      const next = prev.filter((r) => r.id !== id);
      if (activeRecordId === id) {
        setActiveRecordId(next[0]?.id ?? null);
      }
      return next;
    });

    if (user && user.emailVerified && target?.syncedToCloud) {
      void deleteInspectionFromFirestore(id).catch((err) => {
        setSyncError(extractReadableError(err));
      });
    }
  }

  function handleClearRecords() {
    noteTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    noteTimersRef.current.clear();

    const cloudIds = records.filter((r) => r.syncedToCloud).map((r) => r.id);
    setRecords([]);
    setActiveRecordId(null);

    if (user && user.emailVerified && cloudIds.length > 0) {
      void clearInspectionsFromFirestore(cloudIds).catch((err) => {
        setSyncError(extractReadableError(err));
      });
    }
  }

  function handlePrimaryUploadClick() {
    if (activeTab !== 'inspect') {
      setActiveTab('inspect');
      setTimeout(() => fileInputRef.current?.click(), 80);
    } else {
      fileInputRef.current?.click();
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F8F7] text-[#111916]">
      {/* Strict 3-zone top bar */}
      <header className="sticky top-0 z-30 border-b border-[#DDE2DF] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-5 py-3.5 sm:px-6">
          <a
            href="#inspect"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('inspect');
            }}
            className="font-display text-lg font-bold tracking-tight text-[#111916] whitespace-nowrap shrink-0"
          >
            FreshVision AI
          </a>

          <nav aria-label="Primary" className="hidden items-center gap-6 md:flex">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`border-b-2 pb-0.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'border-[#0D6E4E] text-[#111916]'
                      : 'border-transparent text-[#52605A] hover:text-[#111916]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handlePrimaryUploadClick}
            className="rounded-md bg-[#0D6E4E] px-4 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#0A5A40]"
          >
            Upload Sample
          </button>
        </div>

        {/* Compact mobile nav bar */}
        <nav
          aria-label="Mobile navigation"
          className="flex items-center gap-4 overflow-x-auto border-t border-[#EBF0ED] px-5 py-2 md:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                  isActive ? 'text-[#0D6E4E]' : 'text-[#52605A]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-5 py-8 sm:px-6">
        {activeTab === 'inspect' && (
          <InspectView
            records={records}
            activeRecord={activeRecord}
            onSelectRecord={(rec) => setActiveRecordId(rec.id)}
            onAddRecord={handleAddRecord}
            onUpdateNotes={handleUpdateNotes}
            onDeleteRecord={handleDeleteRecord}
            onClearRecords={handleClearRecords}
            fileInputRef={fileInputRef}
            userEmail={user?.email ?? null}
            userDisplayName={user?.displayName ?? null}
            authReady={authReady}
            isSyncing={isSyncing}
            syncError={syncError}
            onSignIn={() => void handleSignIn()}
            onSignOut={() => void handleSignOut()}
          />
        )}
        {activeTab === 'architecture' && <ArchitectureView />}
        {activeTab === 'training' && <TrainingView />}
        {activeTab === 'evaluation' && <EvaluationView />}
        {activeTab === 'validation' && <ValidationView />}
      </main>

      <footer className="border-t border-[#DDE2DF] bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs text-[#66756F] sm:px-6">
          <p>FreshVision AI · Food Freshness Detection &amp; Quality Inspection System</p>
          <p>EfficientNet-B0 Curriculum · Grad-CAM Explainability · PDF &amp; CSV Reporting</p>
        </div>
      </footer>
    </div>
  );
}
